import type { BookRepository } from '../../application/books/BookRepository';
import type { Book } from '../../domain/books/Book';
import { MongoDatabase, normalizeTitle } from './MongoDatabase';

export class MongoBookRepository implements BookRepository {
  constructor(private readonly database: MongoDatabase) {}

  async seedIfEmpty(books: Book[]): Promise<void> {
    for (const book of books) {
      await this.database.books.updateOne(
        { id: book.id }, { $setOnInsert: { ...book, normalizedTitle: normalizeTitle(book.title) } }, { upsert: true },
      );
      await this.database.books.updateOne(
        { id: book.id, normalizedTitle: { $exists: false } }, { $set: { normalizedTitle: normalizeTitle(book.title) } },
      );
      if (book.coverUrl) {
        await this.database.books.updateOne({ id: book.id, $or: [{ coverUrl: { $exists: false } }, { coverUrl: '' }] }, { $set: { coverUrl: book.coverUrl } });
      }
    }
  }
  async findAll(): Promise<Book[]> {
    return (await this.database.books.find({}, { projection: { _id: 0, normalizedTitle: 0 } }).toArray()) as Book[];
  }
  async findById(id: string): Promise<Book | null> {
    return this.database.books.findOne({ id }, { projection: { _id: 0, normalizedTitle: 0 } }) as Promise<Book | null>;
  }

  async create(book: Book): Promise<'created' | 'duplicate-title'> {
    try { await this.database.books.insertOne({ ...book, normalizedTitle: normalizeTitle(book.title) }); return 'created'; }
    catch (error) { if (isDuplicate(error)) return 'duplicate-title'; throw error; }
  }

  async update(id: string, changes: Omit<Book, 'id'>): Promise<'updated' | 'not-found' | 'duplicate-title'> {
    try {
      const result = await this.database.books.updateOne(
        { id }, {
          $set: { ...changes, normalizedTitle: normalizeTitle(changes.title) },
          ...(!changes.coverUrl ? { $unset: { coverUrl: '' } } : {}),
        },
      );
      return result.matchedCount ? 'updated' : 'not-found';
    } catch (error) { if (isDuplicate(error)) return 'duplicate-title'; throw error; }
  }

  async delete(id: string): Promise<boolean> {
    return (await this.database.books.deleteOne({ id })).deletedCount > 0;
  }
}

function isDuplicate(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}
