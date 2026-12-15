import { randomUUID } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { MongoDatabase } from '../../src/infrastructure/persistence/MongoDatabase';
import { MongoAuthRepository } from '../../src/infrastructure/persistence/MongoAuthRepository';
import { MongoBookRepository } from '../../src/infrastructure/persistence/MongoBookRepository';
import { MongoOrderRepository } from '../../src/infrastructure/persistence/MongoOrderRepository';
import { MongoReservationRepository } from '../../src/infrastructure/persistence/MongoReservationRepository';

export function createMongoTestContext() {
  const uri = process.env.MONGODB_TEST_URI ?? 'mongodb://127.0.0.1:27017';
  const name = `mediatheque_test_${randomUUID().replaceAll('-', '')}`;
  const database = new MongoDatabase(uri, name);
  let connected = false;
  const context = {
    database,
    async initialize(): Promise<void> {
      await database.initialize();
      connected = true;
    },
    auth: new MongoAuthRepository(database),
    books: new MongoBookRepository(database),
    orders: new MongoOrderRepository(database),
    reservations: new MongoReservationRepository(database),
    async clear(): Promise<void> {
      await Promise.all([
        database.books.deleteMany({}), database.users.deleteMany({}), database.sessions.deleteMany({}),
        database.reservations.deleteMany({}), database.orders.deleteMany({}),
      ]);
    },
    async closeAndDrop(): Promise<void> {
      await database.close();
      if (!connected) return;
      const client = new MongoClient(uri, { serverSelectionTimeoutMS: 3000 });
      await client.connect();
      try { await client.db(name).dropDatabase(); }
      finally { await client.close(); }
    },
  };
  return context;
}
