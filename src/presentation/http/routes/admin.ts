import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { AdminBookService } from '../../../application/admin/AdminBookService';
import { AdminReservationService } from '../../../application/admin/AdminReservationService';
import { AdminUserService } from '../../../application/admin/AdminUserService';
import type { AuthRepository } from '../../../application/auth/AuthRepository';
import type { BookRepository } from '../../../application/books/BookRepository';
import type { ReservationRepository } from '../../../application/reservations/ReservationRepository';
import type { InventoryRepository } from '../../../application/libraries/InventoryRepository';
import type { LoanRepository } from '../../../application/loans/LoanRepository';
import { IssueLoan } from '../../../application/loans/IssueLoan';
import { ReturnLoan } from '../../../application/loans/ReturnLoan';
import type { Book } from '../../../domain/books/Book';
import type { UserProfile } from '../../../domain/users/User';
import { createPasswordHash } from '../../../infrastructure/security/passwords';
import { publicUser } from '../../../domain/users/User';

export function createAdminRouter(
  auth: AuthRepository,
  books: BookRepository,
  reservations: ReservationRepository,
  inventory: InventoryRepository,
  loans: LoanRepository,
  requireUser: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();
  const bookService = new AdminBookService(books, reservations);
  const userService = new AdminUserService(auth, reservations, loans);
  const reservationService = new AdminReservationService(auth, books, reservations, inventory, loans);
  const issueLoan = new IssueLoan(auth, books, inventory, reservations, loans);
  const returnLoan = new ReturnLoan(loans);
  router.use(requireUser, requireAdmin);

  router.get('/books', async (_request, response) => {
    response.json({ books: await bookService.list() });
  });
  router.get('/books/:id', async (request, response) => {
    const book = await bookService.get(request.params.id);
    if (!book) { response.status(404).json({ error: 'Livre introuvable.' }); return; }
    response.json({ book });
  });
  router.post('/books', async (request, response) => {
    const input = parseBook(request.body);
    if (!input) { response.status(400).json({ error: 'Les champs du livre sont invalides.' }); return; }
    const result = await bookService.create({ id: randomUUID(), ...input });
    if (result.result === 'duplicate-title') { response.status(409).json({ error: 'Un livre porte déjà ce titre.' }); return; }
    response.status(201).json({ book: result.book });
  });
  router.put('/books/:id', async (request, response) => {
    const input = parseBook(request.body);
    if (!input) { response.status(400).json({ error: 'Les champs du livre sont invalides.' }); return; }
    const result = await bookService.update(request.params.id, input);
    if (result.result === 'not-found') { response.status(404).json({ error: 'Livre introuvable.' }); return; }
    if (result.result === 'duplicate-title') { response.status(409).json({ error: 'Un livre porte déjà ce titre.' }); return; }
    response.json({ book: result.book });
  });
  router.delete('/books/:id', async (request, response) => {
    const result = await bookService.delete(request.params.id);
    if (result.result === 'not-found') { response.status(404).json({ error: 'Livre introuvable.' }); return; }
    if (result.result === 'book-reserved') { response.status(409).json({ error: 'Annulez la réservation active avant de supprimer ce livre.' }); return; }
    response.status(204).end();
  });

  router.get('/users', async (_request, response) => {
    response.json({ users: await userService.list() });
  });
  router.get('/users/:id', async (request, response) => {
    const user = await userService.get(request.params.id);
    if (!user) { response.status(404).json({ error: 'Compte introuvable.' }); return; }
    response.json({ user });
  });
  router.post('/users', async (request, response) => {
    const input = parseUser(request.body);
    if (!input) { response.status(400).json({ error: 'Nom, e-mail, mot de passe et profil invalides ou manquants.' }); return; }
    const password = await createPasswordHash(input.password);
    const user = {
      id: randomUUID(), name: input.name, email: input.email, profile: input.profile,
      role: 'member', createdAt: new Date().toISOString(), passwordSalt: password.salt, passwordHash: password.hash,
    } as const;
    const result = await userService.create(user);
    if (result === 'duplicate-email') { response.status(409).json({ error: 'Un compte utilise déjà cette adresse e-mail.' }); return; }
    response.status(201).json({ user: publicUser(user) });
  });
  router.put('/users/:id', async (request, response) => {
    const input = parseUserChanges(request.body);
    if (!input) { response.status(400).json({ error: 'Nom, e-mail ou profil invalide.' }); return; }
    const result = await userService.update(request.params.id, input);
    if (result === 'not-found') { response.status(404).json({ error: 'Compte introuvable.' }); return; }
    if (result === 'duplicate-email') { response.status(409).json({ error: 'Un compte utilise déjà cette adresse e-mail.' }); return; }
    response.json({ user: await userService.get(request.params.id) });
  });
  router.delete('/users/:id', async (request, response) => {
    const result = await userService.delete(request.params.id);
    if (result === 'not-found') { response.status(404).json({ error: 'Compte introuvable.' }); return; }
    if (result === 'last-admin') { response.status(409).json({ error: 'Le dernier administrateur ne peut pas être supprimé.' }); return; }
    if (result === 'active-loans') { response.status(409).json({ error: 'Le compte possède encore des emprunts en cours. Validez leur retour avant la suppression.' }); return; }
    response.status(204).end();
  });
  router.patch('/users/:id/role', async (request, response) => {
    const role = request.body?.role;
    if (role !== 'member' && role !== 'admin') {
      response.status(400).json({ error: 'Le rôle doit être member ou admin.' });
      return;
    }
    const result = await auth.assignRole(request.params.id, role);
    if (result === 'not-found') { response.status(404).json({ error: 'Compte introuvable.' }); return; }
    if (result === 'last-admin') { response.status(409).json({ error: 'Le dernier administrateur ne peut pas perdre ce rôle.' }); return; }
    response.json({ user: await userService.get(request.params.id) });
  });

  router.get('/reservations', async (_request, response) => {
    const rows = await reservationService.list();
    const [allUsers, allBooks, libraries] = await Promise.all([auth.listUsers(), books.findAll(), inventory.listLibraries()]);
    const usersById = new Map(allUsers.map((user) => [user.id, publicUser(user)]));
    const booksById = new Map(allBooks.map((book) => [book.id, book]));
    const librariesById = new Map(libraries.map((library) => [library.id, library]));
    response.json({ reservations: rows.map((reservation) => ({
      ...reservation,
      user: usersById.get(reservation.userId) ?? null,
      book: booksById.get(reservation.documentId) ?? null,
      library: librariesById.get(reservation.libraryId) ?? null,
    })) });
  });
  router.get('/reservations/:id', async (request, response) => {
    const reservation = await reservations.findById(request.params.id);
    if (!reservation) { response.status(404).json({ error: 'Réservation introuvable.' }); return; }
    const [user, book, library] = await Promise.all([
      auth.findById(reservation.userId), books.findById(reservation.documentId), inventory.findLibrary(reservation.libraryId),
    ]);
    response.json({ reservation: { ...reservation, user: user ? publicUser(user) : null, book, library } });
  });
  router.post('/reservations', async (request, response) => {
    const { userId, documentId, libraryId } = request.body ?? {};
    if (!isNonEmptyString(userId) || !isNonEmptyString(documentId) || !isNonEmptyString(libraryId)) {
      response.status(400).json({ error: 'Un membre, un livre et une médiathèque sont requis.' }); return;
    }
    const result = await reservationService.create({ userId, documentId, libraryId });
    if (result.result !== 'created') { sendReservationError(response, result.result); return; }
    response.status(201).json({ reservation: result.reservation });
  });
  router.put('/reservations/:id', async (request, response) => {
    const { userId, documentId, libraryId, active } = request.body ?? {};
    if (!isNonEmptyString(userId) || !isNonEmptyString(documentId) || !isNonEmptyString(libraryId) || typeof active !== 'boolean') {
      response.status(400).json({ error: 'Membre, livre, médiathèque et état de la réservation sont requis.' }); return;
    }
    const result = await reservationService.update(request.params.id, { userId, documentId, libraryId, active });
    if (result.result !== 'updated') { sendReservationError(response, result.result); return; }
    response.json({ reservation: result.reservation });
  });
  router.delete('/reservations/:id', async (request, response) => {
    const result = await reservationService.delete(request.params.id);
    if (result === 'not-found') { response.status(404).json({ error: 'Réservation introuvable.' }); return; }
    response.status(204).end();
  });

  router.get('/inventory', async (request, response) => {
    const libraries = await inventory.listLibraries();
    const libraryId = typeof request.query.libraryId === 'string' ? request.query.libraryId : libraries[0]?.id;
    if (!libraryId) { response.status(503).json({ error: 'Aucune médiathèque n’est configurée.' }); return; }
    if (!await inventory.findLibrary(libraryId)) { response.status(404).json({ error: 'Médiathèque introuvable.' }); return; }
    const [stocks, allBooks, holds, activeLoans] = await Promise.all([
      inventory.listStock(libraryId), books.findAll(), reservations.listActiveAtLibrary(libraryId), loans.listActiveAtLibrary(libraryId),
    ]);
    const bookMap = new Map(allBooks.map((book) => [book.id, book]));
    const stockMap = new Map(stocks.map((stock) => [stock.documentId, stock]));
    response.json({ inventory: allBooks.map((book) => {
      const stock = stockMap.get(book.id);
      const reservedCopies = holds.filter((item) => item.documentId === book.id).length;
      const loanedCopies = activeLoans.filter((item) => item.documentId === book.id).length;
      return {
        id: stock?.id ?? `${libraryId}:${book.id}`, libraryId, documentId: book.id,
        totalCopies: stock?.totalCopies ?? 0, book: bookMap.get(book.id) ?? null, reservedCopies, loanedCopies,
        availableCopies: Math.max(0, (stock?.totalCopies ?? 0) - reservedCopies - loanedCopies),
      };
    }) });
  });
  router.put('/inventory/:libraryId/:documentId', async (request, response) => {
    const { libraryId, documentId } = request.params;
    const totalCopies = request.body?.totalCopies;
    if (!Number.isInteger(totalCopies) || totalCopies < 0 || totalCopies > 10000) {
      response.status(400).json({ error: 'Le nombre d’exemplaires doit être un entier positif.' }); return;
    }
    const [library, book] = await Promise.all([inventory.findLibrary(libraryId), books.findById(documentId)]);
    if (!library) { response.status(404).json({ error: 'Médiathèque introuvable.' }); return; }
    if (!book) { response.status(404).json({ error: 'Livre introuvable.' }); return; }
    const result = await inventory.withBookLock(libraryId, documentId, async () => {
      const [holds, activeLoans] = await Promise.all([
        reservations.listActiveAtLibrary(libraryId), loans.listActiveAtLibrary(libraryId),
      ]);
      const committedCopies = holds.filter((item) => item.documentId === documentId).length
        + activeLoans.filter((item) => item.documentId === documentId).length;
      if (totalCopies < committedCopies) return { committedCopies };
      await inventory.setStock(libraryId, documentId, totalCopies);
      return null;
    });
    if (result) {
      response.status(409).json({ error: `Impossible de descendre sous ${result.committedCopies} exemplaire(s) réservé(s) ou emprunté(s).` }); return;
    }
    response.json({ library, book, totalCopies });
  });

  router.get('/loans/overdue', async (_request, response) => {
    const overdue = await loans.listOverdue();
    const result = await expandLoans(overdue, auth, books, inventory);
    response.json({ count: result.length, loans: result });
  });
  router.get('/loans', async (_request, response) => {
    const result = await expandLoans(await loans.listAll(), auth, books, inventory);
    response.json({ loans: result });
  });
  router.post('/loans', async (request, response) => {
    const { userId, documentId, libraryId, reservationId } = request.body ?? {};
    if (!isNonEmptyString(userId) || !isNonEmptyString(documentId) || !isNonEmptyString(libraryId)
      || (reservationId !== undefined && !isNonEmptyString(reservationId))) {
      response.status(400).json({ error: 'Un membre, un livre et une médiathèque sont requis.' }); return;
    }
    const result = await issueLoan.execute({ userId, documentId, libraryId, ...(reservationId ? { reservationId } : {}) });
    if (result.result !== 'issued') {
      const status = ['user-not-found', 'book-not-found', 'library-not-found', 'reservation-not-found'].includes(result.result) ? 404 : 409;
      const errors: Record<string, string> = {
        'user-not-found': 'Membre introuvable.', 'not-member': 'Un emprunt doit être associé à un membre.',
        'book-not-found': 'Livre introuvable.', 'library-not-found': 'Médiathèque introuvable.',
        'reservation-not-found': 'Réservation introuvable ou non attribuée à ce membre.',
        'reserved-for-another-user': 'Ce livre est réservé par un autre membre.',
        unavailable: 'Aucun exemplaire disponible dans cette médiathèque.',
      };
      response.status(status).json({ error: errors[result.result] }); return;
    }
    response.status(201).json({ loan: result.loan });
  });
  router.post('/loans/:id/return', async (request, response) => {
    const result = await returnLoan.execute(request.params.id);
    if (result.result !== 'returned') {
      const status = result.result === 'not-found' ? 404 : 409;
      response.status(status).json({ error: result.result === 'not-found' ? 'Emprunt introuvable.' : 'Cet emprunt est déjà clôturé.' });
      return;
    }
    response.json({ loan: result.loan });
  });

  return router;
}

async function expandLoans(rows: Awaited<ReturnType<LoanRepository['listAll']>>, auth: AuthRepository, books: BookRepository, inventory: InventoryRepository) {
  const [users, allBooks, libraries] = await Promise.all([auth.listUsers(), books.findAll(), inventory.listLibraries()]);
  const userMap = new Map(users.map((user) => [user.id, publicUser(user)]));
  const bookMap = new Map(allBooks.map((book) => [book.id, book]));
  const libraryMap = new Map(libraries.map((library) => [library.id, library]));
  return rows.map((loan) => ({
    ...loan, user: userMap.get(loan.userId) ?? null,
    book: bookMap.get(loan.documentId) ?? null, library: libraryMap.get(loan.libraryId) ?? null,
    overdue: loan.status === 'active' && Date.parse(loan.dueAt) < Date.now(),
  }));
}

function parseBook(value: unknown): Omit<Book, 'id'> | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (!isBoundedString(body.title, 1, 180) || !isBoundedString(body.author, 1, 140)
    || !isBoundedString(body.category, 1, 80) || !Number.isInteger(body.year)
    || Number(body.year) < 0 || Number(body.year) > 2200
    || !isBoundedString(body.description, 1, 3000)) return null;
  const coverUrl = typeof body.coverUrl === 'string' ? body.coverUrl.trim() : '';
  if (coverUrl && (!isBoundedString(coverUrl, 1, 1000) || !isValidUrl(coverUrl))) return null;
  return {
    title: body.title.trim() as string,
    author: body.author.trim() as string,
    category: body.category.trim() as string,
    year: Number(body.year),
    description: body.description.trim() as string,
    ...(coverUrl ? { coverUrl } : {}),
  };
}

function parseUser(value: unknown): { name: string; email: string; password: string; profile: UserProfile } | null {
  const body = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const base = parseUserChanges(body);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!base || password.length < 10 || password.length > 128) return null;
  return { ...base, password };
}

function parseUserChanges(value: unknown): { name: string; email: string; profile: UserProfile } | null {
  const body = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!isBoundedString(name, 2, 80) || !isBoundedString(email, 3, 254)
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || (body.profile !== 'student' && body.profile !== 'teacher')) return null;
  return { name, email, profile: body.profile };
}

function sendReservationError(response: import('express').Response, result: string): void {
  const status = result === 'not-found' || result.endsWith('not-found') ? 404 : result === 'unavailable' || result === 'quota' ? 409 : 400;
  const messages: Record<string, string> = {
    'not-found': 'Réservation introuvable.', 'user-not-found': 'Membre introuvable.',
    'not-member': 'Une réservation doit être associée à un compte membre.',
    'book-not-found': 'Livre introuvable.', unavailable: 'Ce livre est déjà réservé.',
    quota: 'Le membre a atteint son quota de réservations actives.',
  };
  response.status(status).json({ error: messages[result] ?? 'La réservation est invalide.' });
}

function isNonEmptyString(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0; }
function isBoundedString(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max;
}
function isValidUrl(value: string): boolean {
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:'; }
  catch { return false; }
}
