import type { ReservationRepository } from '../../application/reservations/ReservationRepository';
import type { Reservation } from '../../domain/reservations/Reservation';
import { JsonFileDatabase } from './JsonFileDatabase';

export class JsonReservationRepository implements ReservationRepository {
  constructor(private readonly database: JsonFileDatabase) {}

  withUserLock<T>(_userId: string, operation: () => Promise<T>): Promise<T> {
    return this.database.transaction(() => operation());
  }

  countActive(userId: string): Promise<number> {
    return this.database.transaction((state) =>
      state.reservations.filter((item) => item.userId === userId && item.active).length,
    );
  }

  isDocumentReserved(documentId: string): Promise<boolean> {
    return this.database.transaction((state) =>
      state.reservations.some((item) => item.documentId === documentId && item.active),
    );
  }

  listActiveDocumentIds(): Promise<string[]> {
    return this.database.transaction((state) =>
      [...new Set(state.reservations.filter((item) => item.active).map((item) => item.documentId))],
    );
  }

  save(reservation: Reservation): Promise<void> {
    return this.database.transaction((state) => {
      const index = state.reservations.findIndex((item) => item.id === reservation.id);
      if (index === -1) state.reservations.push({ ...reservation });
      else state.reservations[index] = { ...reservation };
      this.database.markDirty();
    });
  }

  findById(id: string): Promise<Reservation | null> {
    return this.database.transaction((state) => {
      const reservation = state.reservations.find((item) => item.id === id);
      return reservation ? { ...reservation } : null;
    });
  }

  findByUser(userId: string): Promise<Reservation[]> {
    return this.database.transaction((state) =>
      state.reservations.filter((item) => item.userId === userId).map((item) => ({ ...item })),
    );
  }
}
