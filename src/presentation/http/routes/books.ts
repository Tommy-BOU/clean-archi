import { Router } from 'express';
import type { RequestHandler } from 'express';
import { GetLibraryCatalog } from '../../../application/books/GetLibraryCatalog';
import type { BookRepository } from '../../../application/books/BookRepository';
import type { InventoryRepository } from '../../../application/libraries/InventoryRepository';
import type { LoanRepository } from '../../../application/loans/LoanRepository';
import type { ReservationRepository } from '../../../application/reservations/ReservationRepository';

export function createBooksRouter(
  books: BookRepository,
  reservations: ReservationRepository,
  inventory: InventoryRepository,
  loans: LoanRepository,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  const catalog = new GetLibraryCatalog(books, inventory, reservations, loans);
  router.get('/', requireUser, async (request, response) => {
    const libraries = await inventory.listLibraries();
    const requested = typeof request.query.libraryId === 'string' ? request.query.libraryId : libraries[0]?.id;
    if (!requested) { response.status(503).json({ error: 'Aucune médiathèque n’est configurée.' }); return; }
    const result = await catalog.execute(requested, request.user!.id);
    if (!result) { response.status(404).json({ error: 'Médiathèque introuvable.' }); return; }
    response.json(result);
  });
  return router;
}
