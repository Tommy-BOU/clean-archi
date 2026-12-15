import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createLoan, isLoanOverdue, returnLoan } from '../../src/domain/loans/Loan';
import { evaluateLoanIssue } from '../../src/domain/loans/LoanPolicy';

const now = new Date('2026-03-01T10:00:00.000Z');

describe('cycle de vie d’un emprunt', () => {
  it('fixe une date de retour prévue à 21 jours lors de la validation', () => {
    const loan = createLoan({ userId: 'u1', documentId: 'b1', libraryId: 'l1' }, now);
    assert.equal(loan.status, 'active');
    assert.equal(loan.borrowedAt, now.toISOString());
    assert.equal(loan.dueAt, '2026-03-22T10:00:00.000Z');
    assert.equal(loan.returnedAt, undefined);
  });

  it('signale un retard uniquement pour un emprunt actif après sa date prévue', () => {
    const loan = createLoan({ userId: 'u1', documentId: 'b1', libraryId: 'l1' }, now);
    assert.equal(isLoanOverdue(loan, new Date('2026-03-22T10:00:00.000Z')), false);
    assert.equal(isLoanOverdue(loan, new Date('2026-03-22T10:00:01.000Z')), true);
    assert.equal(isLoanOverdue({ ...loan, status: 'returned' }, new Date('2026-04-01T10:00:00.000Z')), false);
  });

  it('enregistre le retour et refuse de valider deux fois le même retour', () => {
    const loan = createLoan({ userId: 'u1', documentId: 'b1', libraryId: 'l1' }, now);
    const returned = returnLoan(loan, '2026-03-20T12:00:00.000Z');
    assert.equal(returned?.status, 'returned');
    assert.equal(returned?.returnedAt, '2026-03-20T12:00:00.000Z');
    assert.equal(returnLoan(returned!, '2026-03-21T12:00:00.000Z'), null);
  });
});

describe('règles d’attribution d’un exemplaire', () => {
  it('n’autorise que le réservataire à emprunter quand une réservation est en attente', () => {
    const holds = [{ id: 'r1', userId: 'u1' }];
    assert.deepEqual(evaluateLoanIssue({ userId: 'u1', availableCopies: 0, activeReservations: holds }), { allowed: true, reservationId: 'r1' });
    assert.deepEqual(evaluateLoanIssue({ userId: 'u2', availableCopies: 1, activeReservations: holds }), { allowed: false, reason: 'reserved-for-another-user' });
  });

  it('permet un emprunt sans réservation si un exemplaire est disponible', () => {
    assert.deepEqual(evaluateLoanIssue({ userId: 'u1', availableCopies: 1, activeReservations: [] }), { allowed: true });
    assert.deepEqual(evaluateLoanIssue({ userId: 'u1', availableCopies: 0, activeReservations: [] }), { allowed: false, reason: 'unavailable' });
  });
});
