import type { BookRepository } from '../../application/books/BookRepository';
import type { Book } from '../../domain/books/Book';
import { MongoDatabase } from './MongoDatabase';

export class MongoBookRepository implements BookRepository {
  constructor(private readonly database: MongoDatabase) {}

  async seedIfEmpty(books: Book[]): Promise<void> {
    for (const book of books) {
      await this.database.books.updateOne({ id: book.id }, { $setOnInsert: book }, { upsert: true });
      if (book.coverUrl) {
        await this.database.books.updateOne({ id: book.id, $or: [{ coverUrl: { $exists: false } }, { coverUrl: '' }] }, { $set: { coverUrl: book.coverUrl } });
      }
    }
  }
  async findAll(): Promise<Book[]> {
    return (await this.database.books.find({}, { projection: { _id: 0 } }).toArray()) as Book[];
  }
  async findById(id: string): Promise<Book | null> {
    return this.database.books.findOne({ id }, { projection: { _id: 0 } }) as Promise<Book | null>;
  }
}
