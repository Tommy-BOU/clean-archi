import type { BookRepository } from '../books/BookRepository';
import type { ReservationRepository } from '../reservations/ReservationRepository';
import type { Book } from '../../domain/books/Book';

export class AdminBookService {
  constructor(
    private readonly books: Pick<BookRepository, 'findAll' | 'findById' | 'create' | 'update' | 'delete'>,
    private readonly reservations: Pick<ReservationRepository, 'isDocumentReserved'>,
  ) {}

  list(): Promise<Book[]> { return this.books.findAll(); }
  get(id: string): Promise<Book | null> { return this.books.findById(id); }
  create(book: Book): Promise<{ result: 'created' | 'duplicate-title'; book?: Book }> {
    return this.books.create(book).then((result) => ({ result, ...(result === 'created' ? { book } : {}) }));
  }
  update(id: string, changes: Omit<Book, 'id'>): Promise<{ result: 'updated' | 'not-found' | 'duplicate-title'; book?: Book }> {
    return this.books.update(id, changes).then((result) => ({
      result,
      ...(result === 'updated' ? { book: { id, ...changes } } : {}),
    }));
  }
  async delete(id: string): Promise<{ result: 'deleted' | 'not-found' | 'book-reserved' }> {
    if (!await this.books.findById(id)) return { result: 'not-found' };
    if (await this.reservations.isDocumentReserved(id)) return { result: 'book-reserved' };
    return { result: await this.books.delete(id) ? 'deleted' : 'not-found' };
  }
}
