import type { AuthRepository } from '../../application/auth/AuthRepository';
import type { AccountRole, StoredUser } from '../../domain/users/User';
import type { UserSession } from '../../domain/users/Session';
import { MongoDatabase } from './MongoDatabase';

export class MongoAuthRepository implements AuthRepository {
  private roleQueue: Promise<void> = Promise.resolve();
  constructor(private readonly database: MongoDatabase) {}

  async findByEmail(email: string): Promise<StoredUser | null> {
    return this.withoutMongoId(await this.database.users.findOne({ email }));
  }
  async findById(id: string): Promise<StoredUser | null> {
    return this.withoutMongoId(await this.database.users.findOne({ id }));
  }
  async createUser(user: StoredUser): Promise<boolean> {
    try { await this.database.users.insertOne(user); return true; }
    catch (error) { if (this.isDuplicate(error)) return false; throw error; }
  }
  async updateUser(id: string, changes: Pick<StoredUser, 'name' | 'email' | 'profile'>): Promise<'updated' | 'not-found' | 'duplicate-email'> {
    try {
      const result = await this.database.users.updateOne({ id }, { $set: changes });
      return result.matchedCount ? 'updated' : 'not-found';
    } catch (error) { if (this.isDuplicate(error)) return 'duplicate-email'; throw error; }
  }
  async deleteUser(id: string): Promise<'deleted' | 'not-found' | 'last-admin'> {
    let release!: () => void;
    const previous = this.roleQueue;
    this.roleQueue = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    try {
      const user = await this.database.users.findOne({ id });
      if (!user) return 'not-found';
      if (user.role === 'admin'
        && await this.database.users.countDocuments({ role: 'admin' }, { limit: 2 }) === 1) return 'last-admin';
      const deleted = await this.database.users.deleteOne({ id });
      if (!deleted.deletedCount) return 'not-found';
      await this.database.sessions.deleteMany({ userId: id });
      return 'deleted';
    } finally { release(); }
  }
  async listUsers(): Promise<StoredUser[]> {
    return (await this.database.users.find({}, { projection: { _id: 0 } }).toArray()) as StoredUser[];
  }
  async hasAdmin(): Promise<boolean> {
    return (await this.database.users.countDocuments({ role: 'admin' }, { limit: 1 })) > 0;
  }
  async assignRole(userId: string, role: AccountRole): Promise<'updated' | 'not-found' | 'last-admin'> {
    let release!: () => void;
    const previous = this.roleQueue;
    this.roleQueue = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    try {
      const user = await this.database.users.findOne({ id: userId });
      if (!user) return 'not-found';
      if (user.role === 'admin' && role !== 'admin'
        && await this.database.users.countDocuments({ role: 'admin' }, { limit: 2 }) === 1) return 'last-admin';
      await this.database.users.updateOne({ id: userId }, { $set: { role } });
      return 'updated';
    } finally { release(); }
  }
  async saveSession(session: UserSession): Promise<void> {
    await this.database.sessions.replaceOne({ tokenHash: session.tokenHash }, session, { upsert: true });
  }
  async findSession(tokenHash: string): Promise<UserSession | null> {
    const result = await this.database.sessions.findOne({ tokenHash }, { projection: { _id: 0 } });
    return result ? { tokenHash: result.tokenHash, userId: result.userId, expiresAt: result.expiresAt } : null;
  }
  async deleteSession(tokenHash: string): Promise<void> {
    await this.database.sessions.deleteOne({ tokenHash });
  }

  private withoutMongoId(document: { _id?: unknown } | null): StoredUser | null {
    if (!document) return null;
    const { _id: _ignored, ...user } = document as StoredUser & { _id?: unknown };
    return user;
  }
  private isDuplicate(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
  }
}
