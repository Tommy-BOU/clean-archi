import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canReserve, reservationLimit } from '../../src/domain/reservations/QuotaPolicy';
import { ReserveDocument } from '../../src/application/reservations/ReserveDocument';
import { ReservationConflictError, type ReservationRepository } from '../../src/application/reservations/ReservationRepository';
import type { Reservation } from '../../src/domain/reservations/Reservation';
import { changeOrderStatus, createOrder, orderTotalCents, type Order } from '../../src/domain/orders/Order';
import type { InventoryRepository } from '../../src/application/libraries/InventoryRepository';
import type { LoanRepository } from '../../src/application/loans/LoanRepository';

describe('règles de quota', () => {
  it('applique les plafonds étudiant et enseignant', () => {
    assert.equal(reservationLimit('student'), 5);
    assert.equal(reservationLimit('teacher'), 10);
    assert.equal(canReserve(4, 'student'), true);
    assert.equal(canReserve(5, 'student'), false);
    assert.equal(canReserve(9, 'teacher'), true);
    assert.equal(canReserve(10, 'teacher'), false);
  });
});

describe('cas d’usage de réservation', () => {
  it('refuse un document déjà réservé sans écrire de réservation', async () => {
    const repository = new MemoryReservations();
    repository.reservedDocumentIds.add('book-1');
    const result = await new ReserveDocument(repository, fakeInventoryWithCopies(1), fakeLoans).execute({ userId: 'user-1', documentId: 'book-1', libraryId: 'lib-01', profile: 'student' });
    assert.deepEqual(result, { accepted: false, reason: 'unavailable' });
    assert.equal(repository.items.length, 0);
  });

  it('refuse au quota et accepte sous le quota', async () => {
    const repository = new MemoryReservations();
    repository.activeByUser.set('at-limit', 5);
    const useCase = new ReserveDocument(repository, fakeInventory, fakeLoans);
    const refused = await useCase.execute({ userId: 'at-limit', documentId: 'book-1', libraryId: 'lib-01', profile: 'student' });
    assert.deepEqual(refused, { accepted: false, reason: 'quota', activeCount: 5, limit: 5 });
    const accepted = await useCase.execute({ userId: 'below-limit', documentId: 'book-2', libraryId: 'lib-01', profile: 'student' });
    assert.equal(accepted.accepted, true);
    assert.equal(repository.items.length, 1);
  });

  it('traduit une collision concurrente en indisponibilité', async () => {
    const repository = new MemoryReservations();
    repository.failNextSave = new ReservationConflictError();
    const result = await new ReserveDocument(repository, fakeInventory, fakeLoans).execute({ userId: 'user-1', documentId: 'book-1', libraryId: 'lib-01', profile: 'teacher' });
    assert.deepEqual(result, { accepted: false, reason: 'unavailable' });
  });
});

describe('règles de commande', () => {
  const lines = [
    { productId: 'book-1', quantity: 2, unitPriceCents: 1250 },
    { productId: 'book-2', quantity: 1, unitPriceCents: 800 },
  ];

  it('crée une commande et calcule le montant en centimes', () => {
    const order = createOrder({ customerId: 'user-1', lines });
    assert.equal(order.customerId, 'user-1');
    assert.equal(order.status, 'created');
    assert.equal(orderTotalCents(order), 3300);
    assert.notEqual(order.lines, lines);
  });
  it('refuse une commande sans ligne', () => {
    assert.throws(() => createOrder({ customerId: 'user-1', lines: [] }), /au moins une ligne/);
  });
  it('autorise created → paid → shipped et rejette une transition invalide', () => {
    const order: Order = createOrder({ customerId: 'user-1', lines });
    assert.equal(changeOrderStatus(order, 'paid').status, 'paid');
    const shipped = changeOrderStatus(changeOrderStatus(order, 'paid'), 'shipped');
    assert.equal(shipped.status, 'shipped');
    assert.throws(() => changeOrderStatus(shipped, 'cancelled'), /Transition de commande invalide/);
  });
});

class MemoryReservations implements ReservationRepository {
  items: Reservation[] = [];
  reservedDocumentIds = new Set<string>();
  activeByUser = new Map<string, number>();
  failNextSave: Error | null = null;
  withUserLock<T>(_userId: string, operation: () => Promise<T>): Promise<T> { return operation(); }
  async countActive(userId: string): Promise<number> { return this.activeByUser.get(userId) ?? 0; }
  async isDocumentReserved(documentId: string): Promise<boolean> { return this.reservedDocumentIds.has(documentId); }
  async listActiveDocumentIds(): Promise<string[]> { return [...this.reservedDocumentIds]; }
  async listAll(): Promise<Reservation[]> { return [...this.items]; }
  async listActiveAtLibrary(libraryId: string): Promise<Reservation[]> {
    return [
      ...this.items.filter((item) => item.libraryId === libraryId && item.active),
      ...[...this.reservedDocumentIds].map((documentId) => ({
        id: `locked-${documentId}`, userId: 'another-user', documentId, libraryId, profile: 'student' as const,
        active: true, createdAt: new Date().toISOString(),
      })),
    ];
  }
  async isDocumentReservedExcept(documentId: string, reservationId: string): Promise<boolean> {
    return this.items.some((item) => item.id !== reservationId && item.documentId === documentId && item.active);
  }
  async save(reservation: Reservation): Promise<void> {
    if (this.failNextSave) { const error = this.failNextSave; this.failNextSave = null; throw error; }
    this.items.push(reservation);
  }
  async findById(id: string): Promise<Reservation | null> { return this.items.find((item) => item.id === id) ?? null; }
  async findByUser(userId: string): Promise<Reservation[]> { return this.items.filter((item) => item.userId === userId); }
  async delete(id: string): Promise<boolean> { const before = this.items.length; this.items = this.items.filter((item) => item.id !== id); return this.items.length !== before; }
  async deleteByUser(userId: string): Promise<void> { this.items = this.items.filter((item) => item.userId !== userId); }
}

const fakeInventoryWithCopies = (totalCopies: number): Pick<InventoryRepository, 'withBookLock' | 'getStock'> => ({
  withBookLock: async (_libraryId, _documentId, operation) => operation(),
  getStock: async (libraryId, documentId) => ({ id: `${libraryId}:${documentId}`, libraryId, documentId, totalCopies }),
});
const fakeInventory = fakeInventoryWithCopies(5);
const fakeLoans: Pick<LoanRepository, 'listActiveAtLibrary'> = { listActiveAtLibrary: async () => [] };
