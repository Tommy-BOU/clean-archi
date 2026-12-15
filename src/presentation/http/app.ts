import express, { type ErrorRequestHandler } from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { OrderRepository } from '../../application/orders/OrderRepository';
import type { ReservationRepository } from '../../application/reservations/ReservationRepository';
import type { AuthRepository } from '../../application/auth/AuthRepository';
import type { BookRepository } from '../../application/books/BookRepository';
import type { InventoryRepository } from '../../application/libraries/InventoryRepository';
import type { LoanRepository } from '../../application/loans/LoanRepository';
import { healthRouter } from './routes/health';
import { createOrdersRouter } from './routes/orders';
import { createReservationsRouter } from './routes/reservations';
import { createAuthRouter } from './routes/auth';
import { createBooksRouter } from './routes/books';
import { createAdminRouter } from './routes/admin';
import { createLibrariesRouter } from './routes/libraries';
import { createLoansRouter } from './routes/loans';
import { createRequireUser, requireAdmin } from './middleware/authentication';

export function createApp(
  reservations: ReservationRepository,
  orders: OrderRepository,
  auth: AuthRepository,
  books: BookRepository,
  inventory: InventoryRepository,
  loans: LoanRepository,
) {
  const app = express();
  const requireUser = createRequireUser(auth);
  const workingDirectoryPublic = path.resolve(process.cwd(), 'public');
  const bundledPublic = path.resolve(__dirname, '../../../public');

  app.disable('x-powered-by');
  app.use(express.static(existsSync(workingDirectoryPublic) ? workingDirectoryPublic : bundledPublic));
  app.use(express.json());
  app.use('/api/health', healthRouter);
  app.use('/api/auth', createAuthRouter(auth));
  app.use('/api/libraries', createLibrariesRouter(inventory));
  app.use('/api/books', createBooksRouter(books, reservations, inventory, loans, requireUser));
  app.use('/api/reservations', createReservationsRouter(reservations, books, inventory, loans, requireUser));
  app.use('/api/loans', createLoansRouter(loans, books, inventory, requireUser));
  app.use('/api/admin', createAdminRouter(auth, books, reservations, inventory, loans, requireUser, requireAdmin));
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
