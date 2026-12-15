import type { Library, LibraryStock } from '../../domain/libraries/Library';

export interface InventoryRepository {
  withBookLock<T>(libraryId: string, documentId: string, operation: () => Promise<T>): Promise<T>;
  listLibraries(): Promise<Library[]>;
  findLibrary(id: string): Promise<Library | null>;
  listStock(libraryId?: string): Promise<LibraryStock[]>;
  getStock(libraryId: string, documentId: string): Promise<LibraryStock | null>;
  setStock(libraryId: string, documentId: string, totalCopies: number): Promise<void>;
  seedInventory(bookIds: string[]): Promise<void>;
  assignLegacyReservations(libraryId: string): Promise<void>;
}
