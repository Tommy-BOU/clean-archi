import { Router } from 'express';
import type { BookRepository } from '../../../application/books/BookRepository';
import type { RequestHandler } from 'express';
import type { ReservationRepository } from '../../../application/reservations/ReservationRepository';

export function createBooksRouter(
  repository: BookRepository,
  reservations: ReservationRepository,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  router.get('/', requireUser, async (_request, response) => {
    const [books, reservedIds] = await Promise.all([
      repository.findAll(),
      reservations.listActiveDocumentIds(),
    ]);
    const reserved = new Set(reservedIds);
    response.json({
      books: books.map((book) => ({ ...book, available: !reserved.has(book.id) })),
    });
  });
  return router;
}
