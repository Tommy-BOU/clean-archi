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
  router.get('/', requireUser, async (request, response) => {
    const userId = request.user!.id;
    const [books, reservedIds, userReservations] = await Promise.all([
      repository.findAll(),
      reservations.listActiveDocumentIds(),
      reservations.findByUser(userId),
    ]);
    const reserved = new Set(reservedIds);
    const previouslyReserved = new Set(userReservations.map((reservation) => reservation.documentId));
    response.json({
      books: books.map((book) => ({
        ...book,
        available: !reserved.has(book.id),
        previouslyReserved: previouslyReserved.has(book.id),
      })),
    });
  });
  return router;
}
