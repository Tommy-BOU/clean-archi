import type { RequestHandler } from 'express';
import { Router } from 'express';
import { ReserveDocument } from '../../../application/reservations/ReserveDocument';
import type { ReservationRepository } from '../../../application/reservations/ReservationRepository';
import type { BookRepository } from '../../../application/books/BookRepository';

export function createReservationsRouter(
  repository: ReservationRepository,
  books: BookRepository,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  const reserveDocument = new ReserveDocument(repository);
  router.use(requireUser);

  router.post('/', async (request, response) => {
    const bookTitle = request.body?.bookTitle;
    if (typeof bookTitle !== 'string' || !bookTitle.trim()) {
      response.status(400).json({ error: 'Choisissez un livre du catalogue.' });
      return;
    }
    const user = request.user!;
    const normalizedTitle = bookTitle.trim().toLocaleLowerCase('fr');
    const book = (await books.findAll()).find(
      (item) => item.title.toLocaleLowerCase('fr') === normalizedTitle,
    );
    if (!book) {
      response.status(404).json({ error: 'Ce livre ne figure pas dans le catalogue.' });
      return;
    }

    const result = await reserveDocument.execute({
      userId: user.id,
      documentId: book.id,
      profile: user.profile,
    });
    if (!result.accepted) {
      if (result.reason === 'unavailable') {
        response.status(409).json({
          error: 'Ce livre est déjà réservé et n’est plus disponible.',
          unavailable: true,
        });
        return;
      }
      response.status(409).json({
        error: 'Vous avez atteint votre quota de réservations actives.',
        activeCount: result.activeCount,
        limit: result.limit,
      });
      return;
    }
    response.status(201).json({ ...result.reservation, book });
  });

  router.get('/', async (request, response) => {
    const user = request.user!;
    const [reservations, catalog] = await Promise.all([
      repository.findByUser(user.id),
      books.findAll(),
    ]);
    const catalogById = new Map(catalog.map((book) => [book.id, book]));
    const activeCount = reservations.filter((reservation) => reservation.active).length;
    response.json({
      reservations: reservations.map((reservation) => ({
        ...reservation,
        book: catalogById.get(reservation.documentId) ?? null,
      })),
      activeCount,
      limit: user.profile === 'teacher' ? 10 : 5,
    });
  });

  router.post('/:id/cancel', async (request, response) => {
    const reservation = await repository.findById(request.params.id);
    if (!reservation || reservation.userId !== request.user!.id) {
      response.status(404).json({ error: 'Réservation introuvable.' });
      return;
    }
    if (!reservation.active) {
      response.status(409).json({ error: 'Cette réservation est déjà annulée.' });
      return;
    }
    const cancelled = { ...reservation, active: false };
    await repository.save(cancelled);
    const book = await books.findById(reservation.documentId);
    response.json({ ...cancelled, book });
  });

  return router;
}
