import { MongoClient, type Collection, type Document, type Db, type Filter } from 'mongodb';
import { readFile } from 'node:fs/promises';
import type { Book } from '../../domain/books/Book';
import type { Order } from '../../domain/orders/Order';
import type { Reservation } from '../../domain/reservations/Reservation';
import type { UserSession } from '../../domain/users/Session';
import type { StoredUser } from '../../domain/users/User';

export interface BookDocument extends Book, Document {}
export interface UserDocument extends StoredUser, Document {}
export interface SessionDocument extends UserSession, Document {}
export interface ReservationDocument extends Reservation, Document {}
export interface OrderDocument extends Order, Document {}

interface LegacyJsonData {
  books?: Book[];
  users?: StoredUser[];
  sessions?: UserSession[];
  reservations?: Reservation[];
  orders?: Order[];
}

export class MongoDatabase {
  private readonly client: MongoClient;
  private database!: Db;

  constructor(uri: string, databaseName: string) {
    this.client = new MongoClient(uri, { serverSelectionTimeoutMS: 3000 });
    this.databaseName = databaseName;
  }

  private readonly databaseName: string;

  async initialize(): Promise<void> {
    await this.client.connect();
    this.database = this.client.db(this.databaseName);
    const booksMissingKey = await this.books.find({ normalizedTitle: { $exists: false } }).project({ id: 1, title: 1 }).toArray();
    await Promise.all(booksMissingKey.map((book) => this.books.updateOne(
      { id: book.id }, { $set: { normalizedTitle: normalizeTitle(book.title) } },
    )));
    await Promise.all([
      this.books.createIndex({ id: 1 }, { unique: true }),
      this.books.createIndex({ normalizedTitle: 1 }, { unique: true }),
      this.users.createIndex({ id: 1 }, { unique: true }),
      this.users.createIndex({ email: 1 }, { unique: true }),
      this.sessions.createIndex({ tokenHash: 1 }, { unique: true }),
      this.reservations.createIndex({ id: 1 }, { unique: true }),
      this.reservations.createIndex(
        { documentId: 1 },
        { unique: true, partialFilterExpression: { active: true } },
      ),
      this.reservations.createIndex({ userId: 1, active: 1 }),
      this.orders.createIndex({ id: 1 }, { unique: true }),
    ]);
  }

  get books(): Collection<BookDocument> { return this.collection<BookDocument>('books'); }
  get users(): Collection<UserDocument> { return this.collection<UserDocument>('users'); }
  get sessions(): Collection<SessionDocument> { return this.collection<SessionDocument>('sessions'); }
  get reservations(): Collection<ReservationDocument> { return this.collection<ReservationDocument>('reservations'); }
  get orders(): Collection<OrderDocument> { return this.collection<OrderDocument>('orders'); }

  async migrateJsonFile(filePath: string): Promise<number> {
    let text: string;
    try {
      text = await readFile(filePath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0;
      throw error;
    }
    const data = JSON.parse(text) as LegacyJsonData;
    const marker = this.database.collection<{ _id: string; status: string }>('migration_metadata');
    let migration = await marker.findOne({ _id: 'legacy-json-import' });
    if (migration?.status === 'complete') return 0;
    if (!migration) {
      const collections = [this.books, this.users, this.sessions, this.reservations, this.orders];
      const counts = await Promise.all(collections.map((collection) => collection.countDocuments()));
      if (counts.some((count) => count > 0)) return 0;
      try { await marker.insertOne({ _id: 'legacy-json-import', status: 'in-progress' }); }
      catch (error) {
        if (!(typeof error === 'object' && error !== null && 'code' in error && error.code === 11000)) throw error;
      }
      migration = await marker.findOne({ _id: 'legacy-json-import' });
      if (migration?.status === 'complete') return 0;
    }

    const activeBookIds = new Set<string>();
    const reservations = (data.reservations ?? []).map((item) => {
      if (!item.active) return item;
      if (activeBookIds.has(item.documentId)) return { ...item, active: false };
      activeBookIds.add(item.documentId);
      return item;
    });
    const upsertBatch = async <T extends Document>(collection: Collection<T>, key: string, records: T[]) => {
      if (!records.length) return 0;
      await Promise.all(records.map((record) => collection.replaceOne(
        { [key]: record[key] } as Filter<T>, record, { upsert: true },
      )));
      return records.length;
    };
    let imported = 0;
    const migratedBooks = (data.books ?? []).map((book) => ({
      ...book,
      normalizedTitle: normalizeTitle(book.title),
    })) as BookDocument[];
    imported += await upsertBatch(this.books, 'id', migratedBooks);
    imported += await upsertBatch(this.users, 'id', (data.users ?? []) as UserDocument[]);
    imported += await upsertBatch(this.sessions, 'tokenHash', (data.sessions ?? []) as SessionDocument[]);
    imported += await upsertBatch(this.reservations, 'id', reservations as ReservationDocument[]);
    imported += await upsertBatch(this.orders, 'id', (data.orders ?? []) as OrderDocument[]);
    await marker.updateOne({ _id: 'legacy-json-import' }, { $set: { status: 'complete' } });
    return imported;
  }

  async close(): Promise<void> {
    await this.client.close();
  }

  private collection<T extends Document>(name: string): Collection<T> {
    if (!this.database) throw new Error('La base MongoDB n’est pas initialisée.');
    return this.database.collection<T>(name);
  }
}

export function normalizeTitle(title: string): string {
  return title.normalize('NFKC').trim().toLocaleLowerCase('fr');
}
