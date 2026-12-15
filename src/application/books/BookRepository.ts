import type { Book } from '../../domain/books/Book';

export interface BookRepository {
  seedIfEmpty(books: Book[]): Promise<void>;
  findAll(): Promise<Book[]>;
  findById(id: string): Promise<Book | null>;
}
