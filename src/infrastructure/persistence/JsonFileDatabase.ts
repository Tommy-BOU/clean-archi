import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Order } from '../../domain/orders/Order';
import type { Reservation } from '../../domain/reservations/Reservation';
import type { Book } from '../../domain/books/Book';
import type { StoredUser } from '../../domain/users/User';
import type { UserSession } from '../../domain/users/Session';

export interface JsonDatabaseState {
  reservations: Reservation[];
  orders: Order[];
  books: Book[];
  users: StoredUser[];
  sessions: UserSession[];
}

interface TransactionContext {
  state: JsonDatabaseState;
  dirty: boolean;
}

const emptyState = (): JsonDatabaseState => ({
  reservations: [],
  orders: [],
  books: [],
  users: [],
  sessions: [],
});

export class JsonFileDatabase {
  private readonly context = new AsyncLocalStorage<TransactionContext>();
  private tail: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async initialize(): Promise<void> {
    await this.transaction(() => undefined);
    await mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      await readFile(this.filePath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await writeFile(this.filePath, `${JSON.stringify(emptyState(), null, 2)}\n`, 'utf8');
    }
  }

  async transaction<T>(operation: (state: JsonDatabaseState) => T | Promise<T>): Promise<T> {
    const active = this.context.getStore();
    if (active) return operation(active.state);

    let release!: () => void;
    const previous = this.tail;
    this.tail = new Promise<void>((resolve) => { release = resolve; });
    await previous;

    try {
      const state = await this.readState();
      const context: TransactionContext = { state, dirty: false };
      const result = await this.context.run(context, () => operation(state));
      if (context.dirty) await this.writeState(state);
      return result;
    } finally {
      release();
    }
  }

  markDirty(): void {
    const context = this.context.getStore();
    if (!context) throw new Error('Une écriture doit être exécutée dans une transaction JSON.');
    context.dirty = true;
  }

  private async readState(): Promise<JsonDatabaseState> {
    try {
      const text = await readFile(this.filePath, 'utf8');
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object') throw new Error('Format de fichier de données invalide.');
      const data = parsed as Partial<JsonDatabaseState>;
      return {
        reservations: Array.isArray(data.reservations) ? data.reservations : [],
        orders: Array.isArray(data.orders) ? data.orders : [],
        books: Array.isArray(data.books) ? data.books : [],
        users: Array.isArray(data.users) ? data.users : [],
        sessions: Array.isArray(data.sessions) ? data.sessions : [],
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyState();
      throw error;
    }
  }

  private async writeState(state: JsonDatabaseState): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    const temporaryPath = `${this.filePath}.${randomUUID()}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
    await rename(temporaryPath, this.filePath);
  }
}
