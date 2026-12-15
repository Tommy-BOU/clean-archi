import type { AuthRepository } from '../../application/auth/AuthRepository';
import type { AccountRole, StoredUser } from '../../domain/users/User';
import type { UserSession } from '../../domain/users/Session';
import { JsonFileDatabase } from './JsonFileDatabase';

export class JsonAuthRepository implements AuthRepository {
  constructor(private readonly database: JsonFileDatabase) {}

  findByEmail(email: string): Promise<StoredUser | null> {
    return this.database.transaction((state) => {
      const user = state.users.find((item) => item.email === email);
      return user ? { ...user } : null;
    });
  }

  findById(id: string): Promise<StoredUser | null> {
    return this.database.transaction((state) => {
      const user = state.users.find((item) => item.id === id);
      return user ? { ...user } : null;
    });
  }

  createUser(user: StoredUser): Promise<boolean> {
    return this.database.transaction((state) => {
      if (state.users.some((item) => item.email === user.email)) return false;
      state.users.push({ ...user });
      this.database.markDirty();
      return true;
    });
  }

  updateUser(id: string, changes: Pick<StoredUser, 'name' | 'email' | 'profile'>): Promise<'updated' | 'not-found' | 'duplicate-email'> {
    return this.database.transaction((state) => {
      const user = state.users.find((item) => item.id === id);
      if (!user) return 'not-found';
      if (state.users.some((item) => item.id !== id && item.email === changes.email)) return 'duplicate-email';
      Object.assign(user, changes);
      this.database.markDirty();
      return 'updated';
    });
  }

  deleteUser(id: string): Promise<'deleted' | 'not-found' | 'last-admin'> {
    return this.database.transaction((state) => {
      const user = state.users.find((item) => item.id === id);
      if (!user) return 'not-found';
      if (user.role === 'admin' && state.users.filter((item) => item.role === 'admin').length === 1) return 'last-admin';
      state.users = state.users.filter((item) => item.id !== id);
      state.sessions = state.sessions.filter((session) => session.userId !== id);
      this.database.markDirty();
      return 'deleted';
    });
  }

  listUsers(): Promise<StoredUser[]> {
    return this.database.transaction((state) => state.users.map((user) => ({ ...user })));
  }

  hasAdmin(): Promise<boolean> {
    return this.database.transaction((state) => state.users.some((user) => user.role === 'admin'));
  }

  assignRole(userId: string, role: AccountRole): Promise<'updated' | 'not-found' | 'last-admin'> {
    return this.database.transaction((state) => {
      const user = state.users.find((item) => item.id === userId);
      if (!user) return 'not-found';
      if (user.role === 'admin' && role !== 'admin'
        && state.users.filter((item) => item.role === 'admin').length === 1) {
        return 'last-admin';
      }
      user.role = role;
      this.database.markDirty();
      return 'updated';
    });
  }

  saveSession(session: UserSession): Promise<void> {
    return this.database.transaction((state) => {
      state.sessions = state.sessions.filter((item) => item.tokenHash !== session.tokenHash);
      state.sessions.push({ ...session });
      this.database.markDirty();
    });
  }

  findSession(tokenHash: string): Promise<UserSession | null> {
    return this.database.transaction((state) => {
      const session = state.sessions.find((item) => item.tokenHash === tokenHash);
      return session ? { ...session } : null;
    });
  }

  deleteSession(tokenHash: string): Promise<void> {
    return this.database.transaction((state) => {
      const next = state.sessions.filter((item) => item.tokenHash !== tokenHash);
      if (next.length !== state.sessions.length) {
        state.sessions = next;
        this.database.markDirty();
      }
    });
  }
}
