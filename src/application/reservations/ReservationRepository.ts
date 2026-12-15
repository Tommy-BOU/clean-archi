import type { Reservation } from '../../domain/reservations/Reservation';

export interface ReservationRepository {
  withUserLock<T>(userId: string, operation: () => Promise<T>): Promise<T>;
  countActive(userId: string): Promise<number>;
  save(reservation: Reservation): Promise<void>;
  findById(id: string): Promise<Reservation | null>;
  findByUser(userId: string): Promise<Reservation[]>;
}
