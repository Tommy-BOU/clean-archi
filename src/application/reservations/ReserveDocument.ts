import { canReserve, reservationLimit } from '../../domain/reservations/QuotaPolicy';
import { createReservation, type Reservation, type UserProfile } from '../../domain/reservations/Reservation';
import type { ReservationRepository } from './ReservationRepository';

export type ReserveResult =
  | { accepted: true; reservation: Reservation }
  | { accepted: false; reason: 'unavailable' }
  | { accepted: false; reason: 'quota'; activeCount: number; limit: number };

export class ReserveDocument {
  constructor(private readonly repository: ReservationRepository) {}

  execute(input: { userId: string; documentId: string; profile: UserProfile }): Promise<ReserveResult> {
    return this.repository.withUserLock(input.userId, async () => {
      if (await this.repository.isDocumentReserved(input.documentId)) {
        return { accepted: false, reason: 'unavailable' };
      }

      const activeCount = await this.repository.countActive(input.userId);
      if (!canReserve(activeCount, input.profile)) {
        return { accepted: false, reason: 'quota', activeCount, limit: reservationLimit(input.profile) };
      }

      const reservation = createReservation(input);
      await this.repository.save(reservation);
      return { accepted: true, reservation };
    });
  }
}
