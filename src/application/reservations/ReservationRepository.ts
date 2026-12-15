import type { Reservation } from '../../domain/reservations/Reservation';

export class ReservationConflictError extends Error {
  constructor() {
    super('Ce livre est déjà réservé.');
    this.name = 'ReservationConflictError';
  }
}

export interface ReservationRepository {
  withUserLock<T>(userId: string, operation: () => Promise<T>): Promise<T>;
  countActive(userId: string): Promise<number>;
  isDocumentReserved(documentId: string): Promise<boolean>;
  listActiveDocumentIds(): Promise<string[]>;
  listAll(): Promise<Reservation[]>;
  listActiveAtLibrary(libraryId: string): Promise<Reservation[]>;
  isDocumentReservedExcept(documentId: string, reservationId: string): Promise<boolean>;
  save(reservation: Reservation): Promise<void>;
  delete(id: string): Promise<boolean>;
  deleteByUser(userId: string): Promise<void>;
  findById(id: string): Promise<Reservation | null>;
  findByUser(userId: string): Promise<Reservation[]>;
}
