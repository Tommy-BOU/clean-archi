import express, { type ErrorRequestHandler } from 'express';
import path from 'node:path';
import type { OrderRepository } from '../../application/orders/OrderRepository';
import type { ReservationRepository } from '../../application/reservations/ReservationRepository';
import { healthRouter } from './routes/health';
import { createOrdersRouter } from './routes/orders';
import { createReservationsRouter } from './routes/reservations';

export function createApp(reservations: ReservationRepository, orders: OrderRepository) {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.static(path.resolve(__dirname, '../../../public')));
  app.use(express.json());
  app.use('/api/health', healthRouter);
  app.use('/api/reservations', createReservationsRouter(reservations));
  app.use('/api/orders', createOrdersRouter(orders));

  app.use((_request, response) => {
    response.status(404).json({ error: 'Route introuvable.' });
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    console.error(error);
    const status = error instanceof SyntaxError && 'body' in error ? 400 : 500;
    response.status(status).json({
      error: status === 400 ? 'Corps JSON invalide.' : 'Erreur interne du serveur.',
    });
  };
  app.use(errorHandler);

  return app;
}
