import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, describe, it } from 'node:test';
import type { Server } from 'node:http';
import { createApp } from '../../src/presentation/http/app';
import { seedBooks } from '../../src/infrastructure/persistence/seedBooks';
import { createBootstrapAdmin } from '../../src/presentation/http/routes/auth';
import { createMongoTestContext } from '../support/mongoTestDatabase';

const context = createMongoTestContext();
const app = createApp(context.reservations, context.orders, context.auth, context.books);
let server: Server;
let baseUrl: string;

async function callApi(route: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (cookie) headers.set('Cookie', cookie);
  return fetch(`${baseUrl}${route}`, { ...init, headers });
}

function sessionCookie(response: Response): string {
  const cookie = response.headers.get('set-cookie');
  assert.ok(cookie, 'Le serveur doit émettre un cookie de session.');
  return cookie.split(';')[0];
}

describe('parcours HTTP membre', () => {
  before(async () => {
    await context.initialize();
    await context.books.seedIfEmpty(seedBooks);
    await createBootstrapAdmin(context.auth, {
      email: 'admin-e2e@example.test', password: 'secret-admin-e2e-2026', name: 'Admin de test',
    });
    server = app.listen(0);
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });
  after(async () => {
    if (server?.listening) await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await context.closeAndDrop();
  });

  it('inscrit, connecte, réserve, affiche l’indisponibilité, puis déconnecte le membre', async () => {
    const book = seedBooks[0];
    assert.equal((await fetch(baseUrl)).status, 200);
    assert.equal((await callApi('/api/books')).status, 401);

    const registered = await callApi('/api/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Membre de test', email: 'membre@example.test', password: 'motdepasse-test-123', profile: 'student', role: 'admin',
      }),
    });
    assert.equal(registered.status, 201);
    const account = await registered.json() as { user: { role: string; profile: string } };
    assert.equal(account.user.role, 'member', 'L’inscription ne doit jamais pouvoir attribuer le rôle admin.');
    assert.equal(account.user.profile, 'student');
    const memberCookie = sessionCookie(registered);

    const catalogResponse = await callApi('/api/books', {}, memberCookie);
    assert.equal(catalogResponse.status, 200);
    const catalog = await catalogResponse.json() as { books: Array<{ id: string; available: boolean; previouslyReserved: boolean }> };
    assert.ok(catalog.books.some((item) => item.id === book.id && item.available && !item.previouslyReserved));

    const reservation = await callApi('/api/reservations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookTitle: book.title }),
    }, memberCookie);
    assert.equal(reservation.status, 201);
    const duplicate = await callApi('/api/reservations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookTitle: book.title }),
    }, memberCookie);
    assert.equal(duplicate.status, 409);

    const updatedCatalog = await callApi('/api/books', {}, memberCookie);
    const updated = await updatedCatalog.json() as { books: Array<{ id: string; available: boolean; previouslyReserved: boolean }> };
    assert.ok(updated.books.some((item) => item.id === book.id && !item.available && item.previouslyReserved));

    const second = await callApi('/api/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Second membre', email: 'second@example.test', password: 'motdepasse-test-456', profile: 'teacher' }),
    });
    assert.equal(second.status, 201);
    const unavailable = await callApi('/api/reservations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookTitle: book.title }),
    }, sessionCookie(second));
    assert.equal(unavailable.status, 409);

    assert.equal((await callApi('/api/auth/logout', { method: 'POST' }, memberCookie)).status, 204);
    assert.equal((await callApi('/api/auth/me', {}, memberCookie)).status, 401);
    const login = await callApi('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'membre@example.test', password: 'motdepasse-test-123' }),
    });
    assert.equal(login.status, 200);
    assert.equal((await login.json() as { user: { role: string } }).user.role, 'member');
  });

  it('réalise le CRUD admin complet des livres, comptes et réservations', async () => {
    const login = await callApi('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin-e2e@example.test', password: 'secret-admin-e2e-2026' }),
    });
    assert.equal(login.status, 200);
    const adminCookie = sessionCookie(login);

    const firstBook = {
      title: 'Test administration unique', author: 'Auteur test', category: 'Essai', year: 2024,
      description: 'Livre de test.',
    };
    const createdBook = await callApi('/api/admin/books', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(firstBook),
    }, adminCookie);
    assert.equal(createdBook.status, 201);
    const bookId = (await createdBook.json() as { book: { id: string } }).book.id;
    const duplicateBook = await callApi('/api/admin/books', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...firstBook, title: ' test administration unique ' }),
    }, adminCookie);
    assert.equal(duplicateBook.status, 409);

    const secondBookResponse = await callApi('/api/admin/books', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...firstBook, title: 'Test administration second livre' }),
    }, adminCookie);
    const secondBookId = (await secondBookResponse.json() as { book: { id: string } }).book.id;
    const updateBook = await callApi(`/api/admin/books/${bookId}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...firstBook, title: 'Test administration modifié' }),
    }, adminCookie);
    assert.equal(updateBook.status, 200);

    const createdUser = await callApi('/api/admin/users', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Compte admin CRUD', email: 'crud-member@example.test', profile: 'student', password: 'secret-member-crud', role: 'admin' }),
    }, adminCookie);
    assert.equal(createdUser.status, 201);
    const member = (await createdUser.json() as { user: { id: string; role: string } }).user;
    assert.equal(member.role, 'member');
    const updateUser = await callApi(`/api/admin/users/${member.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Compte modifié', email: 'crud-member@example.test', profile: 'teacher' }),
    }, adminCookie);
    assert.equal(updateUser.status, 200);
    assert.equal((await updateUser.json() as { user: { profile: string } }).user.profile, 'teacher');

    const createdReservation = await callApi('/api/admin/reservations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: member.id, documentId: bookId }),
    }, adminCookie);
    assert.equal(createdReservation.status, 201);
    const reservationId = (await createdReservation.json() as { reservation: { id: string } }).reservation.id;
    assert.equal((await callApi(`/api/admin/books/${bookId}`, { method: 'DELETE' }, adminCookie)).status, 409);

    const updatedReservation = await callApi(`/api/admin/reservations/${reservationId}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: member.id, documentId: secondBookId, active: true }),
    }, adminCookie);
    assert.equal(updatedReservation.status, 200);
    assert.equal((await callApi(`/api/admin/reservations/${reservationId}`, { method: 'DELETE' }, adminCookie)).status, 204);
    assert.equal((await callApi(`/api/admin/users/${member.id}`, { method: 'DELETE' }, adminCookie)).status, 204);
    assert.equal((await callApi(`/api/admin/books/${bookId}`, { method: 'DELETE' }, adminCookie)).status, 204);
    assert.equal((await callApi(`/api/admin/books/${secondBookId}`, { method: 'DELETE' }, adminCookie)).status, 204);
  });
});
