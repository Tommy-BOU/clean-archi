import type { LoanRepository } from '../../application/loans/LoanRepository';
import type { Loan } from '../../domain/loans/Loan';
import { isLoanOverdue } from '../../domain/loans/Loan';
import { MongoDatabase } from './MongoDatabase';

export class MongoLoanRepository implements LoanRepository {
  constructor(private readonly database: MongoDatabase) {}
  async save(loan: Loan): Promise<void> {
    await this.database.loans.replaceOne({ id: loan.id }, loan, { upsert: true });
  }
  async findById(id: string): Promise<Loan | null> {
    return this.database.loans.findOne({ id }, { projection: { _id: 0 } }) as Promise<Loan | null>;
  }
  async findByUser(userId: string): Promise<Loan[]> {
    return (await this.database.loans.find({ userId }, { projection: { _id: 0 } }).sort({ borrowedAt: -1 }).toArray()) as Loan[];
  }
  async listAll(): Promise<Loan[]> {
    return (await this.database.loans.find({}, { projection: { _id: 0 } }).sort({ borrowedAt: -1 }).toArray()) as Loan[];
  }
  async listActiveAtLibrary(libraryId: string): Promise<Loan[]> {
    return (await this.database.loans.find({ libraryId, status: 'active' }, { projection: { _id: 0 } }).toArray()) as Loan[];
  }
  async listOverdue(now: Date = new Date()): Promise<Loan[]> {
    return (await this.database.loans.find({ status: 'active', dueAt: { $lt: now.toISOString() } }, { projection: { _id: 0 } })
      .sort({ dueAt: 1 }).toArray()).filter((loan) => isLoanOverdue(loan, now)) as Loan[];
  }
}
