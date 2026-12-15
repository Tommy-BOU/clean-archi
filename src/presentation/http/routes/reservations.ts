import type { RequestHandler } from 'express';
import { Router } from 'express';
import { ReserveDocument } from '../../../application/reservations/ReserveDocument';
import type { ReservationRepository } from '../../../application/reservations/ReservationRepository';
import type { BookRepository } from '../../../application/books/BookRepository';
import type { InventoryRepository } from '../../../application/libraries/InventoryRepository';
import type { LoanRepository } from '../../../application/loans/LoanRepository';

export function createReservationsRouter(
  repository: ReservationRepository,
  books: BookRepository,
  inventory: InventoryRepository,
  loans: LoanRepository,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  const reserveDocument = new ReserveDocument(repository, inventory, loans);
  router.use(requireUser);

  router.post('/', async (request, response) => {
    const bookTitle = request.body?.bookTitle;
    const libraryId = request.body?.libraryId;
    if (typeof bookTitle !== 'string' || !bookTitle.trim() || typeof libraryId !== 'string' || !libraryId.trim()) {
      response.status(400).json({ error: 'Choisissez un livre et une médiathèque.' });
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
      libraryId,
      profile: user.profile,
    });
    if (!result.accepted) {
      if (result.reason === 'unavailable') {
        response.status(409).json({
          error: 'Aucun exemplaire n’est disponible dans cette médiathèque.',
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
    response.status(201).json({ ...result.reservation, book, library: await inventory.findLibrary(libraryId) });
  });

  router.get('/', async (request, response) => {
    const user = request.user!;
    const [reservations, catalog, libraries] = await Promise.all([
      repository.findByUser(user.id),
      books.findAll(),
      inventory.listLibraries(),
    ]);
    const catalogById = new Map(catalog.map((book) => [book.id, book]));
    const librariesById = new Map(libraries.map((library) => [library.id, library]));
    const activeCount = reservations.filter((reservation) => reservation.active).length;
    response.json({
      reservations: reservations.map((reservation) => ({
        ...reservation,
        book: catalogById.get(reservation.documentId) ?? null,
        library: librariesById.get(reservation.libraryId) ?? null,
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
