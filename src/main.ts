import 'dotenv/config';
import path from 'node:path';
import { JsonFileDatabase } from './infrastructure/persistence/JsonFileDatabase';
import { JsonAuthRepository } from './infrastructure/persistence/JsonAuthRepository';
import { JsonBookRepository } from './infrastructure/persistence/JsonBookRepository';
import { JsonOrderRepository } from './infrastructure/persistence/JsonOrderRepository';
import { JsonReservationRepository } from './infrastructure/persistence/JsonReservationRepository';
import { seedBooks } from './infrastructure/persistence/seedBooks';
import { createApp } from './presentation/http/app';
import { createBootstrapAdmin } from './presentation/http/routes/auth';

async function start(): Promise<void> {
  const port = Number(process.env.PORT ?? 3000);
  const projectRoot = path.resolve(__dirname, '..');
  const dataFile = path.resolve(projectRoot, process.env.DATA_FILE ?? 'data/mediatheque.json');
  const database = new JsonFileDatabase(dataFile);
  await database.initialize();

  const auth = new JsonAuthRepository(database);
  const books = new JsonBookRepository(database);
  await books.seedIfEmpty(seedBooks);
  await createBootstrapAdmin(auth, {
    email: process.env.BOOTSTRAP_ADMIN_EMAIL,
    password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
    name: process.env.BOOTSTRAP_ADMIN_NAME,
  });

  const reservations = new JsonReservationRepository(database);
  const orders = new JsonOrderRepository(database);
  const app = createApp(reservations, orders, auth, books);
  const server = app.listen(port, () => {
    console.log(`API démarrée sur http://localhost:${port}`);
    console.log(`Données JSON : ${dataFile}`);
  });

  function shutdown(signal: string): void {
    console.log(`${signal} reçu, arrêt du serveur…`);
    server.close((error) => {
      if (error) {
        console.error('Erreur pendant l’arrêt du serveur :', error);
        process.exitCode = 1;
      }
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((error: unknown) => {
  console.error('Impossible de démarrer l’API :', error);
  process.exitCode = 1;
});
