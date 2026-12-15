import type { Loan } from '../../domain/loans/Loan';

export interface LoanRepository {
  save(loan: Loan): Promise<void>;
  findById(id: string): Promise<Loan | null>;
  findByUser(userId: string): Promise<Loan[]>;
  listAll(): Promise<Loan[]>;
  listActiveAtLibrary(libraryId: string): Promise<Loan[]>;
  listOverdue(now?: Date): Promise<Loan[]>;
}
