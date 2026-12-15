import type { BookRepository } from '../../application/books/BookRepository';
import type { Book } from '../../domain/books/Book';
import { JsonFileDatabase } from './JsonFileDatabase';

export class JsonBookRepository implements BookRepository {
  constructor(private readonly database: JsonFileDatabase) {}

  create(book: Book): Promise<'created' | 'duplicate-title'> {
    return this.database.transaction((state) => {
      const title = normalizeTitle(book.title);
      if (state.books.some((item) => normalizeTitle(item.title) === title)) return 'duplicate-title';
      if (state.books.some((item) => item.id === book.id)) return 'duplicate-title';
      state.books.push({ ...book });
      this.database.markDirty();
      return 'created';
    });
  }

  update(id: string, changes: Omit<Book, 'id'>): Promise<'updated' | 'not-found' | 'duplicate-title'> {
    return this.database.transaction((state) => {
      const index = state.books.findIndex((item) => item.id === id);
      if (index < 0) return 'not-found';
      if (state.books.some((item) => item.id !== id && normalizeTitle(item.title) === normalizeTitle(changes.title))) {
        return 'duplicate-title';
      }
      state.books[index] = { id, ...changes };
      this.database.markDirty();
      return 'updated';
    });
  }

  delete(id: string): Promise<boolean> {
    return this.database.transaction((state) => {
      const next = state.books.filter((item) => item.id !== id);
      if (next.length === state.books.length) return false;
      state.books = next;
      this.database.markDirty();
      return true;
    });
  }

  seedIfEmpty(books: Book[]): Promise<void> {
    return this.database.transaction((state) => {
      if (state.books.length === 0) {
        state.books = books.map((book) => ({ ...book }));
        this.database.markDirty();
        return;
      }

      const defaults = new Map(books.map((book) => [book.id, book]));
      const existingIds = new Set(state.books.map((book) => book.id));
      const additions = books.filter((book) => !existingIds.has(book.id)).map((book) => ({ ...book }));
      let changed = additions.length > 0;
      state.books.push(...additions);
      state.books = state.books.map((book) => {
        const coverUrl = defaults.get(book.id)?.coverUrl;
        if (!book.coverUrl && coverUrl) {
          changed = true;
          return { ...book, coverUrl };
        }
        return book;
      });
      if (changed) this.database.markDirty();
    });
  }

  findAll(): Promise<Book[]> {
    return this.database.transaction((state) => state.books.map((book) => ({ ...book })));
  }

  findById(id: string): Promise<Book | null> {
    return this.database.transaction((state) => {
      const book = state.books.find((item) => item.id === id);
      return book ? { ...book } : null;
    });
  }
}

function normalizeTitle(title: string): string {
  return title.normalize('NFKC').trim().toLocaleLowerCase('fr');
}
