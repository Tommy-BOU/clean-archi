import type { AuthRepository } from '../auth/AuthRepository';
import type { BookRepository } from '../books/BookRepository';
import type { InventoryRepository } from '../libraries/InventoryRepository';
import type { LoanRepository } from '../loans/LoanRepository';
import { ReservationConflictError, type ReservationRepository } from '../reservations/ReservationRepository';
import { canReserve } from '../../domain/reservations/QuotaPolicy';
import type { Reservation } from '../../domain/reservations/Reservation';
import { createReservation } from '../../domain/reservations/Reservation';

export type AdminReservationCreateResult =
  | { result: 'created'; reservation: Reservation }
  | { result: 'user-not-found' | 'not-member' | 'book-not-found' | 'library-not-found' | 'unavailable' | 'quota' };
export type AdminReservationUpdateResult =
  | { result: 'updated'; reservation: Reservation }
  | { result: 'not-found' | 'user-not-found' | 'not-member' | 'book-not-found' | 'library-not-found' | 'unavailable' | 'quota' };

export class AdminReservationService {
  constructor(
    private readonly users: Pick<AuthRepository, 'findById'>,
    private readonly books: Pick<BookRepository, 'findById'>,
    private readonly reservations: Pick<ReservationRepository,
      'withUserLock' | 'countActive' | 'listAll' | 'listActiveAtLibrary' | 'findByUser' | 'findById' | 'save' | 'delete'>,
    private readonly inventory: Pick<InventoryRepository, 'withBookLock' | 'findLibrary' | 'getStock'>,
    private readonly loans: Pick<LoanRepository, 'listActiveAtLibrary'>,
  ) {}

  list(): Promise<Reservation[]> { return this.reservations.listAll(); }

  async create(input: { userId: string; documentId: string; libraryId: string }): Promise<AdminReservationCreateResult> {
    const user = await this.users.findById(input.userId);
    if (!user) return { result: 'user-not-found' };
    if (user.role !== 'member') return { result: 'not-member' };
    if (!await this.books.findById(input.documentId)) return { result: 'book-not-found' };
    if (!await this.inventory.findLibrary(input.libraryId)) return { result: 'library-not-found' };

    return this.inventory.withBookLock(input.libraryId, input.documentId, () => this.reservations.withUserLock(user.id, async () => {
      const stock = await this.inventory.getStock(input.libraryId, input.documentId);
      if (!stock) return { result: 'unavailable' };
      const [holds, activeLoans] = await Promise.all([
        this.reservations.listActiveAtLibrary(input.libraryId),
        this.loans.listActiveAtLibrary(input.libraryId),
      ]);
      const bookHolds = holds.filter((item) => item.documentId === input.documentId);
      if (bookHolds.some((item) => item.userId === user.id)
        || stock.totalCopies - bookHolds.length - activeLoans.filter((item) => item.documentId === input.documentId).length < 1) {
        return { result: 'unavailable' };
      }
      const activeCount = await this.reservations.countActive(user.id);
      if (!canReserve(activeCount, user.profile)) return { result: 'quota' };
      const reservation = createReservation({
        userId: user.id, documentId: input.documentId, libraryId: input.libraryId, profile: user.profile,
      });
      try {
        await this.reservations.save(reservation);
        return { result: 'created', reservation };
      } catch (error) {
        if (error instanceof ReservationConflictError) return { result: 'unavailable' };
        throw error;
      }
    }));
  }

  async update(
    id: string,
    input: { userId: string; documentId: string; libraryId: string; active: boolean },
  ): Promise<AdminReservationUpdateResult> {
    const initial = await this.reservations.findById(id);
    if (!initial) return { result: 'not-found' };
    const targetUser = await this.users.findById(input.userId);
    if (!targetUser) return { result: 'user-not-found' };
    if (targetUser.role !== 'member') return { result: 'not-member' };
    if (!await this.books.findById(input.documentId)) return { result: 'book-not-found' };
    if (!await this.inventory.findLibrary(input.libraryId)) return { result: 'library-not-found' };

    return this.withBookLocks([
      [initial.libraryId, initial.documentId], [input.libraryId, input.documentId],
    ], () => this.withUserLocks([initial.userId, targetUser.id], async () => {
      const current = await this.reservations.findById(id);
      if (!current) return { result: 'not-found' };
      if (input.active) {
        const stock = await this.inventory.getStock(input.libraryId, input.documentId);
        if (!stock) return { result: 'unavailable' };
        const activeCount = await this.reservations.countActive(targetUser.id);
        const currentCountsForUser = current.active && current.userId === targetUser.id;
        if (!canReserve(activeCount - Number(currentCountsForUser), targetUser.profile)) return { result: 'quota' };
        const [holds, activeLoans] = await Promise.all([
          this.reservations.listActiveAtLibrary(input.libraryId),
          this.loans.listActiveAtLibrary(input.libraryId),
        ]);
        const moving = current.libraryId !== input.libraryId || current.documentId !== input.documentId;
        const otherHolds = holds.filter((item) => item.documentId === input.documentId && item.id !== id);
        const loanCount = activeLoans.filter((item) => item.documentId === input.documentId).length;
        if (moving && stock.totalCopies - otherHolds.length - loanCount < 1) return { result: 'unavailable' };
        if (otherHolds.some((item) => item.userId === targetUser.id)) return { result: 'unavailable' };
      }
      const updated: Reservation = {
        ...current, userId: targetUser.id, documentId: input.documentId, libraryId: input.libraryId,
        profile: targetUser.profile, active: input.active,
      };
      try {
        await this.reservations.save(updated);
        return { result: 'updated', reservation: updated };
      } catch (error) {
        if (error instanceof ReservationConflictError) return { result: 'unavailable' };
        throw error;
      }
    }));
  }

  async delete(id: string): Promise<'deleted' | 'not-found'> {
    if (!await this.reservations.findById(id)) return 'not-found';
    return await this.reservations.delete(id) ? 'deleted' : 'not-found';
  }

  private withUserLocks<T>(userIds: string[], operation: () => Promise<T>): Promise<T> {
    const sorted = [...new Set(userIds)].sort();
    const acquire = (index: number): Promise<T> => index >= sorted.length
      ? operation()
      : this.reservations.withUserLock(sorted[index], () => acquire(index + 1));
    return acquire(0);
  }

  private withBookLocks<T>(locations: Array<[string, string]>, operation: () => Promise<T>): Promise<T> {
    const sorted = [...new Map(locations.map((location) => [location.join(':'), location])).values()]
      .sort((left, right) => left.join(':').localeCompare(right.join(':')));
    const acquire = (index: number): Promise<T> => index >= sorted.length
      ? operation()
      : this.inventory.withBookLock(sorted[index][0], sorted[index][1], () => acquire(index + 1));
    return acquire(0);
  }
}
