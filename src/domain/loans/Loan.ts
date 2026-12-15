export type LoanStatus = 'active' | 'returned';

export interface Loan {
  id: string;
  userId: string;
  documentId: string;
  libraryId: string;
  reservationId?: string;
  status: LoanStatus;
  borrowedAt: string;
  dueAt: string;
  returnedAt?: string;
}

export const DEFAULT_LOAN_DAYS = 21;

export function createLoan(
  input: { userId: string; documentId: string; libraryId: string; reservationId?: string },
  now: Date = new Date(),
): Loan {
  const borrowedAt = now.toISOString();
  const dueAt = new Date(now.getTime() + DEFAULT_LOAN_DAYS * 24 * 60 * 60 * 1000).toISOString();
  return {
    id: crypto.randomUUID(), ...input, status: 'active', borrowedAt, dueAt,
  };
}

export function isLoanOverdue(loan: Loan, now: Date = new Date()): boolean {
  return loan.status === 'active' && Date.parse(loan.dueAt) < now.getTime();
}

export function returnLoan(loan: Loan, returnedAt: string = new Date().toISOString()): Loan | null {
  if (loan.status !== 'active') return null;
  return { ...loan, status: 'returned', returnedAt };
}
