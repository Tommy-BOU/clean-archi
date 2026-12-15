import type { AuthRepository } from '../auth/AuthRepository';
import type { BookRepository } from '../books/BookRepository';
import type { InventoryRepository } from '../libraries/InventoryRepository';
import type { LoanRepository } from './LoanRepository';
import type { ReservationRepository } from '../reservations/ReservationRepository';
import { createLoan, type Loan } from '../../domain/loans/Loan';
import { evaluateLoanIssue } from '../../domain/loans/LoanPolicy';

export type IssueLoanResult =
  | { result: 'issued'; loan: Loan }
  | { result: 'user-not-found' | 'not-member' | 'book-not-found' | 'library-not-found' | 'reservation-not-found' | 'reserved-for-another-user' | 'unavailable' };

export class IssueLoan {
  constructor(
    private readonly users: Pick<AuthRepository, 'findById'>,
    private readonly books: Pick<BookRepository, 'findById'>,
    private readonly inventory: Pick<InventoryRepository, 'withBookLock' | 'findLibrary' | 'getStock'>,
    private readonly reservations: Pick<ReservationRepository, 'listActiveAtLibrary' | 'save'>,
    private readonly loans: Pick<LoanRepository, 'listActiveAtLibrary' | 'save'>,
  ) {}

  async execute(input: {
    userId: string;
    documentId: string;
    libraryId: string;
    reservationId?: string;
    now?: Date;
  }): Promise<IssueLoanResult> {
    return this.inventory.withBookLock(input.libraryId, input.documentId, async () => {
      const [user, book, library, stock] = await Promise.all([
        this.users.findById(input.userId),
        this.books.findById(input.documentId),
        this.inventory.findLibrary(input.libraryId),
        this.inventory.getStock(input.libraryId, input.documentId),
      ]);
      if (!user) return { result: 'user-not-found' };
      if (user.role !== 'member') return { result: 'not-member' };
      if (!book) return { result: 'book-not-found' };
      if (!library) return { result: 'library-not-found' };
      if (!stock) return { result: 'unavailable' };

      const [holds, activeLoans] = await Promise.all([
        this.reservations.listActiveAtLibrary(input.libraryId),
        this.loans.listActiveAtLibrary(input.libraryId),
      ]);
      const bookHolds = holds.filter((item) => item.documentId === input.documentId);
      if (input.reservationId && !bookHolds.some((item) => item.id === input.reservationId && item.userId === user.id)) {
        return { result: 'reservation-not-found' };
      }
      const decision = evaluateLoanIssue({
        userId: user.id,
        availableCopies: stock.totalCopies - activeLoans.filter((item) => item.documentId === input.documentId).length - bookHolds.length,
        activeReservations: bookHolds,
      });
      if (!decision.allowed) return { result: decision.reason };
      const reservationId = input.reservationId ?? decision.reservationId;
      const loan = createLoan({
        userId: user.id,
        documentId: input.documentId,
        libraryId: input.libraryId,
        ...(reservationId ? { reservationId } : {}),
      }, input.now);
      await this.loans.save(loan);
      if (reservationId) {
        const hold = bookHolds.find((item) => item.id === reservationId)!;
        await this.reservations.save({ ...hold, active: false, loanId: loan.id });
      }
      return { result: 'issued', loan };
    });
  }
}
