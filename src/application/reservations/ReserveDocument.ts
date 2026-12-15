import { canReserve, reservationLimit } from '../../domain/reservations/QuotaPolicy';
import { createReservation, type Reservation, type UserProfile } from '../../domain/reservations/Reservation';
import { ReservationConflictError, type ReservationRepository } from './ReservationRepository';
import type { InventoryRepository } from '../libraries/InventoryRepository';
import type { LoanRepository } from '../loans/LoanRepository';

export type ReserveResult =
  | { accepted: true; reservation: Reservation }
  | { accepted: false; reason: 'unavailable' }
  | { accepted: false; reason: 'quota'; activeCount: number; limit: number };

export class ReserveDocument {
  constructor(
    private readonly repository: ReservationRepository,
    private readonly inventory: Pick<InventoryRepository, 'withBookLock' | 'getStock'>,
    private readonly loans: Pick<LoanRepository, 'listActiveAtLibrary'>,
  ) {}

  execute(input: { userId: string; documentId: string; libraryId: string; profile: UserProfile }): Promise<ReserveResult> {
    return this.inventory.withBookLock(input.libraryId, input.documentId, () =>
      this.repository.withUserLock(input.userId, async () => {
      const stock = await this.inventory.getStock(input.libraryId, input.documentId);
      if (!stock) return { accepted: false, reason: 'unavailable' };
      const [holds, activeLoans] = await Promise.all([
        this.repository.listActiveAtLibrary(input.libraryId),
        this.loans.listActiveAtLibrary(input.libraryId),
      ]);
      const bookHolds = holds.filter((item) => item.documentId === input.documentId);
      if (bookHolds.some((item) => item.userId === input.userId)
        || stock.totalCopies - bookHolds.length - activeLoans.filter((item) => item.documentId === input.documentId).length < 1) {
        return { accepted: false, reason: 'unavailable' };
      }

      const activeCount = await this.repository.countActive(input.userId);
      if (!canReserve(activeCount, input.profile)) {
        return { accepted: false, reason: 'quota', activeCount, limit: reservationLimit(input.profile) };
      }

      const reservation = createReservation(input);
      try {
        await this.repository.save(reservation);
      } catch (error) {
        if (error instanceof ReservationConflictError) return { accepted: false, reason: 'unavailable' };
        throw error;
      }
      return { accepted: true, reservation };
    }));
  }
}
