import { ReservationConflictError, type ReservationRepository } from '../../application/reservations/ReservationRepository';
import type { Reservation } from '../../domain/reservations/Reservation';
import { MongoDatabase } from './MongoDatabase';

export class MongoReservationRepository implements ReservationRepository {
  private readonly userQueues = new Map<string, Promise<void>>();
  constructor(private readonly database: MongoDatabase) {}

  async withUserLock<T>(userId: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.userQueues.get(userId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => { release = resolve; });
    this.userQueues.set(userId, current);
    await previous;
    try { return await operation(); }
    finally {
      release();
      if (this.userQueues.get(userId) === current) this.userQueues.delete(userId);
    }
  }
  countActive(userId: string): Promise<number> {
    return this.database.reservations.countDocuments({ userId, active: true });
  }
  async isDocumentReserved(documentId: string): Promise<boolean> {
    return (await this.database.reservations.countDocuments({ documentId, active: true }, { limit: 1 })) > 0;
  }
  async listActiveDocumentIds(): Promise<string[]> {
    const rows = await this.database.reservations.find({ active: true }, { projection: { documentId: 1, _id: 0 } }).toArray();
    return [...new Set(rows.map((item) => item.documentId))];
  }
  async listAll(): Promise<Reservation[]> {
    return (await this.database.reservations.find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).toArray()) as Reservation[];
  }
  async listActiveAtLibrary(libraryId: string): Promise<Reservation[]> {
    return (await this.database.reservations.find({ libraryId, active: true }, { projection: { _id: 0 } }).toArray()) as Reservation[];
  }
  async isDocumentReservedExcept(documentId: string, reservationId: string): Promise<boolean> {
    return (await this.database.reservations.countDocuments(
      { documentId, active: true, id: { $ne: reservationId } }, { limit: 1 },
    )) > 0;
  }
  async delete(id: string): Promise<boolean> {
    return (await this.database.reservations.deleteOne({ id })).deletedCount > 0;
  }
  async deleteByUser(userId: string): Promise<void> {
    await this.database.reservations.deleteMany({ userId });
  }
  async save(reservation: Reservation): Promise<void> {
    try { await this.database.reservations.replaceOne({ id: reservation.id }, reservation, { upsert: true }); }
    catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000 && reservation.active) {
        throw new ReservationConflictError();
      }
      throw error;
    }
  }
  async findById(id: string): Promise<Reservation | null> {
    return this.database.reservations.findOne({ id }, { projection: { _id: 0 } }) as Promise<Reservation | null>;
  }
  async findByUser(userId: string): Promise<Reservation[]> {
    return (await this.database.reservations.find({ userId }, { projection: { _id: 0 } }).toArray()) as Reservation[];
  }
}
