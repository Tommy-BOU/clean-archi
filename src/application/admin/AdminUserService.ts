import type { AuthRepository } from '../auth/AuthRepository';
import type { ReservationRepository } from '../reservations/ReservationRepository';
import type { LoanRepository } from '../loans/LoanRepository';
import type { StoredUser } from '../../domain/users/User';
import { publicUser, type User } from '../../domain/users/User';

type UserChanges = Pick<StoredUser, 'name' | 'email' | 'profile'>;

export class AdminUserService {
  constructor(
    private readonly users: Pick<AuthRepository, 'listUsers' | 'findById' | 'findByEmail' | 'createUser' | 'updateUser' | 'deleteUser'>,
    private readonly reservations: Pick<ReservationRepository, 'deleteByUser'>,
    private readonly loans: Pick<LoanRepository, 'findByUser'>,
  ) {}

  async list(): Promise<User[]> { return (await this.users.listUsers()).map(publicUser); }
  async get(id: string): Promise<User | null> {
    const user = await this.users.findById(id);
    return user ? publicUser(user) : null;
  }
  async create(user: StoredUser): Promise<'created' | 'duplicate-email'> {
    const member: StoredUser = { ...user, role: 'member' };
    return await this.users.createUser(member) ? 'created' : 'duplicate-email';
  }
  async update(id: string, changes: UserChanges): Promise<'updated' | 'not-found' | 'duplicate-email'> {
    const clean = { ...changes, name: changes.name.trim(), email: changes.email.trim().toLowerCase() };
    return this.users.updateUser(id, clean);
  }
  async delete(id: string): Promise<'deleted' | 'not-found' | 'last-admin' | 'active-loans'> {
    const user = await this.users.findById(id);
    if (!user) return 'not-found';
    if ((await this.loans.findByUser(id)).some((loan) => loan.status === 'active')) return 'active-loans';
    const result = await this.users.deleteUser(id);
    if (result === 'deleted') await this.reservations.deleteByUser(id);
    return result;
  }
}
