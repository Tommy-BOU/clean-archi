import { canReserve, reservationLimit } from '../../domain/reservations/QuotaPolicy';
import { createReservation, type Reservation, type UserProfile } from '../../domain/reservations/Reservation';
import type { ReservationRepository } from './ReservationRepository';

export type ReserveResult =
  | { accepted: true; reservation: Reservation }
  | { accepted: false; activeCount: number; limit: number };

export class ReserveDocument {
  constructor(private readonly repository: ReservationRepository) {}

  execute(input: { userId: string; documentId: string; profile: UserProfile }): Promise<ReserveResult> {
    return this.repository.withUserLock(input.userId, async () => {
      const activeCount = await this.repository.countActive(input.userId);
      if (!canReserve(activeCount, input.profile)) {
        return { accepted: false, activeCount, limit: reservationLimit(input.profile) };
      }

      const reservation = createReservation(input);
      await this.repository.save(reservation);
      return { accepted: true, reservation };
    });
  }
}
