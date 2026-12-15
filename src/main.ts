import 'dotenv/config';
import path from 'node:path';
import { MongoDatabase } from './infrastructure/persistence/MongoDatabase';
import { MongoAuthRepository } from './infrastructure/persistence/MongoAuthRepository';
import { MongoBookRepository } from './infrastructure/persistence/MongoBookRepository';
import { MongoOrderRepository } from './infrastructure/persistence/MongoOrderRepository';
import { MongoReservationRepository } from './infrastructure/persistence/MongoReservationRepository';
import { seedBooks } from './infrastructure/persistence/seedBooks';
import { createApp } from './presentation/http/app';
import { createBootstrapAdmin } from './presentation/http/routes/auth';

async function start(): Promise<void> {
  const port = Number(process.env.PORT ?? 3000);
  const projectRoot = path.resolve(__dirname, '..');
  const dataFile = path.resolve(projectRoot, process.env.DATA_FILE ?? 'data/mediatheque.json');
  const database = new MongoDatabase(
    process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017',
    process.env.MONGODB_DATABASE ?? 'mediatheque',
  );
  await database.initialize();
  const imported = await database.migrateJsonFile(dataFile);
  if (imported > 0) console.log(`${imported} enregistrements importés depuis le fichier JSON.`);

  const auth = new MongoAuthRepository(database);
  const books = new MongoBookRepository(database);
  await books.seedIfEmpty(seedBooks);
  await createBootstrapAdmin(auth, {
    email: process.env.BOOTSTRAP_ADMIN_EMAIL,
    password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
    name: process.env.BOOTSTRAP_ADMIN_NAME,
  });

  const reservations = new MongoReservationRepository(database);
  const orders = new MongoOrderRepository(database);
  const app = createApp(reservations, orders, auth, books);
  const server = app.listen(port, () => {
    console.log(`API démarrée sur http://localhost:${port}`);
    console.log(`Base MongoDB : ${process.env.MONGODB_DATABASE ?? 'mediatheque'}`);
  });

  function shutdown(signal: string): void {
    console.log(`${signal} reçu, arrêt du serveur…`);
    server.close((error) => {
      if (error) {
        console.error('Erreur pendant l’arrêt du serveur :', error);
        process.exitCode = 1;
      }
      void database.close();
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((error: unknown) => {
  console.error('Impossible de démarrer l’API :', error);
  process.exitCode = 1;
});
