import type { Book } from '../../domain/books/Book';

export interface BookRepository {
  seedIfEmpty(books: Book[]): Promise<void>;
  findAll(): Promise<Book[]>;
  findById(id: string): Promise<Book | null>;
  create(book: Book): Promise<'created' | 'duplicate-title'>;
  update(id: string, changes: Omit<Book, 'id'>): Promise<'updated' | 'not-found' | 'duplicate-title'>;
  delete(id: string): Promise<boolean>;
}
