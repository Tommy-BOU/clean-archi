import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { LoanRepository } from '../../../application/loans/LoanRepository';
import type { BookRepository } from '../../../application/books/BookRepository';
import type { InventoryRepository } from '../../../application/libraries/InventoryRepository';

export function createLoansRouter(
  repository: Pick<LoanRepository, 'findByUser'>,
  books: Pick<BookRepository, 'findAll'>,
  inventory: Pick<InventoryRepository, 'listLibraries'>,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  router.use(requireUser);
  router.get('/', async (request, response) => {
    const [loans, allBooks, libraries] = await Promise.all([
      repository.findByUser(request.user!.id), books.findAll(), inventory.listLibraries(),
    ]);
    const bookMap = new Map(allBooks.map((book) => [book.id, book]));
    const libraryMap = new Map(libraries.map((library) => [library.id, library]));
    response.json({ loans: loans.map((loan) => ({
      ...loan, book: bookMap.get(loan.documentId) ?? null, library: libraryMap.get(loan.libraryId) ?? null,
      overdue: loan.status === 'active' && Date.parse(loan.dueAt) < Date.now(),
    })) });
  });
  return router;
}
