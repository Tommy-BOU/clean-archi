import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { AdminBookService } from '../../../application/admin/AdminBookService';
import { AdminReservationService } from '../../../application/admin/AdminReservationService';
import { AdminUserService } from '../../../application/admin/AdminUserService';
import type { AuthRepository } from '../../../application/auth/AuthRepository';
import type { BookRepository } from '../../../application/books/BookRepository';
import type { ReservationRepository } from '../../../application/reservations/ReservationRepository';
import type { Book } from '../../../domain/books/Book';
import type { UserProfile } from '../../../domain/users/User';
import { createPasswordHash } from '../../../infrastructure/security/passwords';
import { publicUser } from '../../../domain/users/User';

export function createAdminRouter(
  auth: AuthRepository,
  books: BookRepository,
  reservations: ReservationRepository,
  requireUser: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();
  const bookService = new AdminBookService(books, reservations);
  const userService = new AdminUserService(auth, reservations);
  const reservationService = new AdminReservationService(auth, books, reservations);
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
    const [allUsers, allBooks] = await Promise.all([auth.listUsers(), books.findAll()]);
    const usersById = new Map(allUsers.map((user) => [user.id, publicUser(user)]));
    const booksById = new Map(allBooks.map((book) => [book.id, book]));
    response.json({ reservations: rows.map((reservation) => ({
      ...reservation,
      user: usersById.get(reservation.userId) ?? null,
      book: booksById.get(reservation.documentId) ?? null,
    })) });
  });
  router.get('/reservations/:id', async (request, response) => {
    const reservation = await reservations.findById(request.params.id);
    if (!reservation) { response.status(404).json({ error: 'Réservation introuvable.' }); return; }
    const [user, book] = await Promise.all([auth.findById(reservation.userId), books.findById(reservation.documentId)]);
    response.json({ reservation: { ...reservation, user: user ? publicUser(user) : null, book } });
  });
  router.post('/reservations', async (request, response) => {
    const { userId, documentId } = request.body ?? {};
    if (!isNonEmptyString(userId) || !isNonEmptyString(documentId)) {
      response.status(400).json({ error: 'Un membre et un livre sont requis.' }); return;
    }
    const result = await reservationService.create({ userId, documentId });
    if (result.result !== 'created') { sendReservationError(response, result.result); return; }
    response.status(201).json({ reservation: result.reservation });
  });
  router.put('/reservations/:id', async (request, response) => {
    const { userId, documentId, active } = request.body ?? {};
    if (!isNonEmptyString(userId) || !isNonEmptyString(documentId) || typeof active !== 'boolean') {
      response.status(400).json({ error: 'Membre, livre et disponibilité de la réservation sont requis.' }); return;
    }
    const result = await reservationService.update(request.params.id, { userId, documentId, active });
    if (result.result !== 'updated') { sendReservationError(response, result.result); return; }
    response.json({ reservation: result.reservation });
  });
  router.delete('/reservations/:id', async (request, response) => {
    const result = await reservationService.delete(request.params.id);
    if (result === 'not-found') { response.status(404).json({ error: 'Réservation introuvable.' }); return; }
    response.status(204).end();
  });

  return router;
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
