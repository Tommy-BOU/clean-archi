import 'dotenv/config';
import path from 'node:path';
import { JsonFileDatabase } from './infrastructure/persistence/JsonFileDatabase';
import { JsonOrderRepository } from './infrastructure/persistence/JsonOrderRepository';
import { JsonReservationRepository } from './infrastructure/persistence/JsonReservationRepository';
import { createApp } from './presentation/http/app';

async function start(): Promise<void> {
  const port = Number(process.env.PORT ?? 3000);
  const projectRoot = path.resolve(__dirname, '..');
  const dataFile = path.resolve(projectRoot, process.env.DATA_FILE ?? 'data/mediatheque.json');
  const database = new JsonFileDatabase(dataFile);
  await database.initialize();

  const reservations = new JsonReservationRepository(database);
  const orders = new JsonOrderRepository(database);
  const app = createApp(reservations, orders);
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
