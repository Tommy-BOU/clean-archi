import { Router } from 'express';
import { ReserveDocument } from '../../../application/reservations/ReserveDocument';
import type { ReservationRepository } from '../../../application/reservations/ReservationRepository';
import type { UserProfile } from '../../../domain/reservations/Reservation';

export function createReservationsRouter(repository: ReservationRepository): Router {
  const router = Router();
  const reserveDocument = new ReserveDocument(repository);

  router.post('/', async (request, response) => {
    const { userId, documentId, profile } = request.body ?? {};
    if (!isNonEmptyString(userId) || !isNonEmptyString(documentId) || !isProfile(profile)) {
      response.status(400).json({
        error: 'userId, documentId et profile (student ou teacher) sont obligatoires.',
      });
      return;
    }

    const result = await reserveDocument.execute({ userId, documentId, profile });
    if (!result.accepted) {
      response.status(409).json({
        error: 'Quota de réservations atteint.',
        activeCount: result.activeCount,
        limit: result.limit,
      });
      return;
    }
    response.status(201).json(result.reservation);
  });

  router.get('/', async (request, response) => {
    const userId = request.query.userId;
    if (!isNonEmptyString(userId)) {
      response.status(400).json({ error: 'Le paramètre userId est obligatoire.' });
      return;
    }
    const reservations = await repository.findByUser(userId);
    response.json({
      reservations,
      activeCount: reservations.filter((reservation) => reservation.active).length,
    });
  });

  router.post('/:id/cancel', async (request, response) => {
    const reservation = await repository.findById(request.params.id);
    if (!reservation) {
      response.status(404).json({ error: 'Réservation introuvable.' });
      return;
    }
    if (!reservation.active) {
      response.status(409).json({ error: 'Cette réservation est déjà annulée.' });
      return;
    }
    await repository.save({ ...reservation, active: false });
    response.json({ ...reservation, active: false });
  });

  return router;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isProfile(value: unknown): value is UserProfile {
  return value === 'student' || value === 'teacher';
}
