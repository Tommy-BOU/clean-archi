import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { describe, it, before, after, beforeEach } from 'node:test';
import type { Reservation } from '../../src/domain/reservations/Reservation';
import { createMongoTestContext } from '../support/mongoTestDatabase';

const context = createMongoTestContext();

describe('dépôts MongoDB', () => {
  before(async () => { await context.initialize(); });
  beforeEach(async () => { await context.clear(); });
  after(async () => { await context.closeAndDrop(); });

  it('crée un compte, empêche les e-mails en double et persiste les sessions', async () => {
    const user = {
      id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.test', profile: 'student' as const,
      role: 'member' as const, createdAt: new Date().toISOString(), passwordSalt: 'salt', passwordHash: 'hash',
    };
    assert.equal(await context.auth.createUser(user), true);
    assert.equal((await context.auth.findByEmail(user.email))?.name, user.name);
    assert.equal(await context.auth.createUser({ ...user, id: 'user-2' }), false);
    const session = { tokenHash: 'token-hash', userId: user.id, expiresAt: new Date(Date.now() + 60_000).toISOString() };
    await context.auth.saveSession(session);
    assert.deepEqual(await context.auth.findSession(session.tokenHash), session);
    await context.auth.deleteSession(session.tokenHash);
    assert.equal(await context.auth.findSession(session.tokenHash), null);
  });

  it('ajoute les livres manquants sans écraser un livre déjà stocké', async () => {
    const existing = { id: 'book-1', title: 'Titre personnalisé', author: 'Auteur', category: 'Roman', year: 2020, description: 'Custom' };
    await context.database.books.insertOne(existing);
    await context.books.seedIfEmpty([
      { ...existing, title: 'Titre de seed' },
      { id: 'book-2', title: 'Second titre', author: 'Autrice', category: 'Essai', year: 2021, description: 'Seed' },
    ]);
    assert.equal((await context.books.findById('book-1'))?.title, 'Titre personnalisé');
    assert.equal((await context.books.findById('book-2'))?.title, 'Second titre');
  });

  it('persiste plusieurs réservations par exemplaire disponible et les sépare par médiathèque', async () => {
    const first: Reservation = {
      id: 'reservation-1', userId: 'user-1', documentId: 'book-1', profile: 'student', active: true,
      libraryId: 'lib-01', createdAt: new Date().toISOString(),
    };
    await context.reservations.save(first);
    await context.reservations.save({ ...first, id: 'reservation-2', userId: 'user-2' });
    await context.reservations.save({ ...first, id: 'reservation-3', userId: 'user-3', libraryId: 'lib-02' });
    assert.equal((await context.reservations.listActiveAtLibrary('lib-01')).length, 2);
    assert.equal((await context.reservations.listActiveAtLibrary('lib-02')).length, 1);
    await context.reservations.save({ ...first, active: false });
    await context.reservations.save({ ...first, id: 'reservation-2', userId: 'user-2', active: false });
    assert.equal(await context.reservations.isDocumentReserved('book-1'), true);
    assert.equal(await context.reservations.countActive('user-2'), 0);
  });

  it('persiste une commande et son état', async () => {
    const order = {
      id: 'order-1', customerId: 'user-1', lines: [{ productId: 'book-1', quantity: 2, unitPriceCents: 500 }],
      status: 'paid' as const, createdAt: new Date().toISOString(),
    };
    await context.orders.save(order);
    assert.deepEqual(await context.orders.findById(order.id), order);
  });

  it('importe le JSON historique une fois et laisse le fichier source inchangé', async () => {
    const folder = await mkdtemp(path.join(os.tmpdir(), 'mediatheque-json-migration-'));
    const file = path.join(folder, 'mediatheque.json');
    const data = {
      books: [{ id: 'legacy-book', title: 'Ancien titre', author: 'Auteur', category: 'Roman', year: 2000, description: 'JSON' }],
      users: [], sessions: [], reservations: [], orders: [],
    };
    const source = `${JSON.stringify(data, null, 2)}\n`;
    try {
      await writeFile(file, source, 'utf8');
      assert.equal(await context.database.migrateJsonFile(file), 1);
      assert.equal(await context.database.migrateJsonFile(file), 0);
      assert.equal((await context.books.findById('legacy-book'))?.title, 'Ancien titre');
      assert.equal(await readFile(file, 'utf8'), source);
    } finally { await rm(folder, { recursive: true, force: true }); }
  });
});
