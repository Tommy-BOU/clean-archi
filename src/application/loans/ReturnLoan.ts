import type { LoanRepository } from './LoanRepository';
import { returnLoan, type Loan } from '../../domain/loans/Loan';

export class ReturnLoan {
  constructor(private readonly loans: LoanRepository) {}

  async execute(id: string, returnedAt?: string): Promise<{ result: 'returned'; loan: Loan } | { result: 'not-found' | 'already-returned' }> {
    const loan = await this.loans.findById(id);
    if (!loan) return { result: 'not-found' };
    const returned = returnLoan(loan, returnedAt);
    if (!returned) return { result: 'already-returned' };
    await this.loans.save(returned);
    return { result: 'returned', loan: returned };
  }
}
