import type { BookRepository } from './BookRepository';
import type { InventoryRepository } from '../libraries/InventoryRepository';
import type { LoanRepository } from '../loans/LoanRepository';
import type { ReservationRepository } from '../reservations/ReservationRepository';

export class GetLibraryCatalog {
  constructor(
    private readonly books: Pick<BookRepository, 'findAll'>,
    private readonly inventory: Pick<InventoryRepository, 'findLibrary' | 'listStock'>,
    private readonly reservations: Pick<ReservationRepository, 'listActiveAtLibrary' | 'findByUser'>,
    private readonly loans: Pick<LoanRepository, 'listActiveAtLibrary'>,
  ) {}

  async execute(libraryId: string, userId: string) {
    const library = await this.inventory.findLibrary(libraryId);
    if (!library) return null;
    const [books, stocks, holds, loans, userReservations] = await Promise.all([
      this.books.findAll(), this.inventory.listStock(libraryId),
      this.reservations.listActiveAtLibrary(libraryId), this.loans.listActiveAtLibrary(libraryId),
      this.reservations.findByUser(userId),
    ]);
    const stockByBook = new Map(stocks.map((stock) => [stock.documentId, stock.totalCopies]));
    const holdCounts = countByBook(holds.map((item) => item.documentId));
    const loanCounts = countByBook(loans.map((item) => item.documentId));
    return {
      library,
      books: books.map((book) => {
        const totalCopies = stockByBook.get(book.id) ?? 0;
        const availableCopies = Math.max(0, totalCopies - (holdCounts.get(book.id) ?? 0) - (loanCounts.get(book.id) ?? 0));
        return {
          ...book,
          totalCopies,
          availableCopies,
          available: availableCopies > 0,
          previouslyReserved: userReservations.some((item) => item.libraryId === libraryId && item.documentId === book.id),
        };
      }),
    };
  }
}

function countByBook(documentIds: string[]): Map<string, number> {
  const result = new Map<string, number>();
  for (const id of documentIds) result.set(id, (result.get(id) ?? 0) + 1);
  return result;
}
