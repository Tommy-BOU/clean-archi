import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AdminBookService } from '../../src/application/admin/AdminBookService';
import { AdminUserService } from '../../src/application/admin/AdminUserService';
import { AdminReservationService } from '../../src/application/admin/AdminReservationService';
import type { Book } from '../../src/domain/books/Book';
import type { Reservation } from '../../src/domain/reservations/Reservation';
import type { StoredUser } from '../../src/domain/users/User';

const book = (id: string, title = `Livre ${id}`): Book => ({
  id, title, author: 'Auteur', category: 'Roman', year: 2020, description: 'Description',
});
const user = (id: string, role: 'member' | 'admin' = 'member'): StoredUser => ({
  id, name: `Membre ${id}`, email: `${id}@example.test`, profile: 'student', role,
  createdAt: new Date().toISOString(), passwordSalt: 'sel', passwordHash: 'empreinte',
});
const reservation = (id: string, userId: string, documentId: string, active = true): Reservation => ({
  id, userId, documentId, libraryId: 'lib-01', profile: 'student', active, createdAt: new Date().toISOString(),
});

describe('CRUD des livres par un administrateur', () => {
  it('crée, liste, modifie et supprime un livre', async () => {
    const repository = new MemoryBookRepository();
    const service = new AdminBookService(repository, new MemoryReservations());
    assert.equal((await service.create(book('b1'))).result, 'created');
    assert.equal((await service.list()).length, 1);
    assert.equal((await service.update('b1', { ...book('b1'), title: 'Nouveau titre' })).result, 'updated');
    assert.equal((await service.get('b1'))?.title, 'Nouveau titre');
    assert.equal((await service.delete('b1')).result, 'deleted');
    assert.equal(await service.get('b1'), null);
  });

  it('empêche les doublons de titre et la suppression d’un livre réservé', async () => {
    const repository = new MemoryBookRepository([book('b1', 'Même titre')]);
    const reservations = new MemoryReservations();
    reservations.items.push(reservation('r1', 'u1', 'b1'));
    const service = new AdminBookService(repository, reservations);
    assert.equal((await service.create(book('b2', ' même titre '))).result, 'duplicate-title');
    assert.equal((await service.delete('b1')).result, 'book-reserved');
    assert.ok(await service.get('b1'));
  });
});

describe('CRUD des comptes par un administrateur', () => {
  it('crée les comptes comme membres et protège le rôle admin lors des modifications', async () => {
    const repository = new MemoryAuthRepository();
    const service = new AdminUserService(repository, new MemoryReservations(), new MemoryLoans());
    const newUser = { ...user('u1'), role: 'admin' as const };
    assert.equal(await service.create(newUser), 'created');
    assert.equal((await service.get('u1'))?.role, 'member');
    assert.equal(await service.update('u1', { name: 'Nom modifié', email: 'new@example.test', profile: 'teacher' }), 'updated');
    assert.deepEqual(await service.get('u1'), {
      id: 'u1', name: 'Nom modifié', email: 'new@example.test', profile: 'teacher', role: 'member',
      createdAt: newUser.createdAt,
    });
  });

  it('refuse la suppression du dernier admin et nettoie sessions/réservations à la suppression d’un membre', async () => {
    const repository = new MemoryAuthRepository([user('admin', 'admin'), user('member')]);
    const reservations = new MemoryReservations();
    reservations.items.push(reservation('r1', 'member', 'b1'));
    repository.sessionsByUser.set('member', 1);
    const service = new AdminUserService(repository, reservations, new MemoryLoans());
    assert.equal(await service.delete('admin'), 'last-admin');
    assert.equal(await service.delete('member'), 'deleted');
    assert.equal(await service.get('member'), null);
    assert.equal(reservations.items.length, 0);
    assert.equal(repository.sessionsByUser.has('member'), false);
  });
});

describe('CRUD des réservations par un administrateur', () => {
  it('crée pour un membre avec son quota, modifie puis supprime la réservation', async () => {
    const users = new MemoryAuthRepository([user('u1')]);
    const books = new MemoryBookRepository([book('b1'), book('b2')]);
    const reservations = new MemoryReservations();
    const service = new AdminReservationService(users, books, reservations, new MemoryInventory(), new MemoryLoans());

    const created = await service.create({ userId: 'u1', documentId: 'b1', libraryId: 'lib-01' });
    assert.equal(created.result, 'created');
    if (created.result !== 'created') return;
    const updated = await service.update(created.reservation.id, { userId: 'u1', documentId: 'b2', libraryId: 'lib-01', active: true });
    assert.equal(updated.result, 'updated');
    if (updated.result !== 'updated') return;
    assert.equal(updated.reservation.documentId, 'b2');
    assert.equal(await service.delete(created.reservation.id), 'deleted');
    assert.equal(await reservations.isDocumentReserved('b2'), false);
  });

  it('refuse de réserver un livre indisponible ou pour un compte inexistant', async () => {
    const users = new MemoryAuthRepository([user('u1'), user('u2')]);
    const books = new MemoryBookRepository([book('b1')]);
    const reservations = new MemoryReservations([reservation('r1', 'u1', 'b1')]);
    const service = new AdminReservationService(users, books, reservations, new MemoryInventory(), new MemoryLoans());
    assert.equal((await service.create({ userId: 'u2', documentId: 'b1', libraryId: 'lib-01' })).result, 'unavailable');
    assert.equal((await service.create({ userId: 'missing', documentId: 'b1', libraryId: 'lib-01' })).result, 'user-not-found');
  });
});

class MemoryBookRepository {
  constructor(public items: Book[] = []) {}
  async list(): Promise<Book[]> { return [...this.items]; }
  async findAll(): Promise<Book[]> { return this.list(); }
  async findById(id: string): Promise<Book | null> { return this.items.find((item) => item.id === id) ?? null; }
  async create(bookToAdd: Book): Promise<'created' | 'duplicate-title'> {
    if (this.items.some((item) => item.title.trim().toLocaleLowerCase('fr') === bookToAdd.title.trim().toLocaleLowerCase('fr'))) return 'duplicate-title';
    this.items.push(bookToAdd); return 'created';
  }
  async update(id: string, changes: Omit<Book, 'id'>): Promise<'updated' | 'not-found' | 'duplicate-title'> {
    const index = this.items.findIndex((item) => item.id === id);
    if (index < 0) return 'not-found';
    if (this.items.some((item) => item.id !== id && item.title.trim().toLocaleLowerCase('fr') === changes.title.trim().toLocaleLowerCase('fr'))) return 'duplicate-title';
    this.items[index] = { id, ...changes }; return 'updated';
  }
  async delete(id: string): Promise<boolean> {
    const before = this.items.length; this.items = this.items.filter((item) => item.id !== id); return this.items.length < before;
  }
}

class MemoryAuthRepository {
  sessionsByUser = new Map<string, number>();
  constructor(public items: StoredUser[] = []) {}
  async listUsers(): Promise<StoredUser[]> { return [...this.items]; }
  async findById(id: string): Promise<StoredUser | null> { return this.items.find((item) => item.id === id) ?? null; }
  async findByEmail(email: string): Promise<StoredUser | null> { return this.items.find((item) => item.email === email) ?? null; }
  async createUser(candidate: StoredUser): Promise<boolean> {
    if (await this.findByEmail(candidate.email)) return false;
    this.items.push(candidate); return true;
  }
  async updateUser(id: string, changes: Pick<StoredUser, 'name' | 'email' | 'profile'>): Promise<'updated' | 'not-found' | 'duplicate-email'> {
    const found = await this.findById(id);
    if (!found) return 'not-found';
    if (this.items.some((item) => item.id !== id && item.email === changes.email)) return 'duplicate-email';
    Object.assign(found, changes); return 'updated';
  }
  async deleteUser(id: string): Promise<'deleted' | 'not-found' | 'last-admin'> {
    const found = await this.findById(id);
    if (!found) return 'not-found';
    if (found.role === 'admin' && this.items.filter((item) => item.role === 'admin').length === 1) return 'last-admin';
    this.items = this.items.filter((item) => item.id !== id); this.sessionsByUser.delete(id); return 'deleted';
  }
}

class MemoryReservations {
  constructor(public items: Reservation[] = []) {}
  async isDocumentReserved(id: string): Promise<boolean> { return this.items.some((item) => item.active && item.documentId === id); }
  async isDocumentReservedExcept(documentId: string, reservationId: string): Promise<boolean> {
    return this.items.some((item) => item.id !== reservationId && item.active && item.documentId === documentId);
  }
  async listAll(): Promise<Reservation[]> { return [...this.items]; }
  async listActiveAtLibrary(libraryId: string): Promise<Reservation[]> {
    return this.items.filter((item) => item.libraryId === libraryId && item.active);
  }
  async withUserLock<T>(_userId: string, operation: () => Promise<T>): Promise<T> { return operation(); }
  async countActive(userId: string): Promise<number> { return this.items.filter((item) => item.active && item.userId === userId).length; }
  async findById(id: string): Promise<Reservation | null> { return this.items.find((item) => item.id === id) ?? null; }
  async findByUser(userId: string): Promise<Reservation[]> { return this.items.filter((item) => item.userId === userId); }
  async save(item: Reservation): Promise<void> {
    if (item.active && this.items.some((other) => other.id !== item.id && other.active && other.documentId === item.documentId)) throw new Error('Ce livre est déjà réservé.');
    const index = this.items.findIndex((other) => other.id === item.id);
    if (index < 0) this.items.push(item); else this.items[index] = item;
  }
  async delete(id: string): Promise<boolean> {
    const before = this.items.length; this.items = this.items.filter((item) => item.id !== id); return this.items.length < before;
  }
  async deleteByUser(userId: string): Promise<void> { this.items = this.items.filter((item) => item.userId !== userId); }
}

class MemoryInventory {
  async withBookLock<T>(_libraryId: string, _documentId: string, operation: () => Promise<T>): Promise<T> { return operation(); }
  async findLibrary(id: string) { return id === 'lib-01' ? { id, name: 'Centrale', city: 'Paris', address: 'Adresse' } : null; }
  async getStock(libraryId: string, documentId: string) {
    return libraryId === 'lib-01' ? { id: `${libraryId}:${documentId}`, libraryId, documentId, totalCopies: 1 } : null;
  }
}
class MemoryLoans {
  async listActiveAtLibrary(_libraryId: string) { return []; }
  async findByUser(_userId: string) { return []; }
}
