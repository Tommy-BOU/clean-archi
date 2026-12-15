import type { BookRepository } from '../../application/books/BookRepository';
import type { Book } from '../../domain/books/Book';
import { JsonFileDatabase } from './JsonFileDatabase';

export class JsonBookRepository implements BookRepository {
  constructor(private readonly database: JsonFileDatabase) {}

  seedIfEmpty(books: Book[]): Promise<void> {
    return this.database.transaction((state) => {
      if (state.books.length === 0) {
        state.books = books.map((book) => ({ ...book }));
        this.database.markDirty();
        return;
      }

      const defaults = new Map(books.map((book) => [book.id, book]));
      let changed = false;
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
