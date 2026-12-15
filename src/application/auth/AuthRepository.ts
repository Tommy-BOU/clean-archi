import type { AccountRole, StoredUser } from '../../domain/users/User';
import type { UserSession } from '../../domain/users/Session';

export interface AuthRepository {
  findByEmail(email: string): Promise<StoredUser | null>;
  findById(id: string): Promise<StoredUser | null>;
  createUser(user: StoredUser): Promise<boolean>;
  updateUser(id: string, changes: Pick<StoredUser, 'name' | 'email' | 'profile'>): Promise<'updated' | 'not-found' | 'duplicate-email'>;
  deleteUser(id: string): Promise<'deleted' | 'not-found' | 'last-admin'>;
  listUsers(): Promise<StoredUser[]>;
  hasAdmin(): Promise<boolean>;
  assignRole(userId: string, role: AccountRole): Promise<'updated' | 'not-found' | 'last-admin'>;
  saveSession(session: UserSession): Promise<void>;
  findSession(tokenHash: string): Promise<UserSession | null>;
  deleteSession(tokenHash: string): Promise<void>;
}
