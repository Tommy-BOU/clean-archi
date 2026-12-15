import type { InventoryRepository } from '../../application/libraries/InventoryRepository';
import type { Library, LibraryStock } from '../../domain/libraries/Library';
import { seedLibraries } from './seedLibraries';
import { MongoDatabase } from './MongoDatabase';

export class MongoInventoryRepository implements InventoryRepository {
  private readonly locks = new Map<string, Promise<void>>();
  constructor(private readonly database: MongoDatabase) {}

  async withBookLock<T>(libraryId: string, documentId: string, operation: () => Promise<T>): Promise<T> {
    const key = `${libraryId}:${documentId}`;
    const previous = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => { release = resolve; });
    this.locks.set(key, current);
    await previous;
    try { return await operation(); }
    finally { release(); if (this.locks.get(key) === current) this.locks.delete(key); }
  }

  async listLibraries(): Promise<Library[]> {
    return (await this.database.libraries.find({}, { projection: { _id: 0 } }).sort({ city: 1, name: 1 }).toArray()) as Library[];
  }
  async findLibrary(id: string): Promise<Library | null> {
    return this.database.libraries.findOne({ id }, { projection: { _id: 0 } }) as Promise<Library | null>;
  }
  async listStock(libraryId?: string): Promise<LibraryStock[]> {
    return (await this.database.inventory.find(libraryId ? { libraryId } : {}, { projection: { _id: 0 } }).toArray()) as LibraryStock[];
  }
  async getStock(libraryId: string, documentId: string): Promise<LibraryStock | null> {
    return this.database.inventory.findOne({ libraryId, documentId }, { projection: { _id: 0 } }) as Promise<LibraryStock | null>;
  }
  async setStock(libraryId: string, documentId: string, totalCopies: number): Promise<void> {
    await this.database.inventory.updateOne(
      { libraryId, documentId },
      { $set: { totalCopies }, $setOnInsert: { id: `${libraryId}:${documentId}`, libraryId, documentId } },
      { upsert: true },
    );
  }
  async seedInventory(bookIds: string[]): Promise<void> {
    for (const library of seedLibraries) {
      await this.database.libraries.updateOne({ id: library.id }, { $setOnInsert: library }, { upsert: true });
    }
    const operations = seedLibraries.flatMap((library, libraryIndex) => bookIds.map((documentId, bookIndex) => {
      const totalCopies = 1 + ((libraryIndex + bookIndex) % 3);
      return {
        updateOne: {
          filter: { libraryId: library.id, documentId },
          update: { $setOnInsert: { id: `${library.id}:${documentId}`, libraryId: library.id, documentId, totalCopies } },
          upsert: true,
        },
      };
    }));
    if (operations.length) await this.database.inventory.bulkWrite(operations, { ordered: false });
  }
  async assignLegacyReservations(libraryId: string): Promise<void> {
    await this.database.reservations.updateMany(
      { libraryId: { $exists: false } }, { $set: { libraryId } },
    );
  }
}
