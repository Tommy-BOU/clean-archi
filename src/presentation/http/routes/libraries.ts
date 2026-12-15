import { Router } from 'express';
import type { InventoryRepository } from '../../../application/libraries/InventoryRepository';

export function createLibrariesRouter(inventory: Pick<InventoryRepository, 'listLibraries'>): Router {
  const router = Router();
  router.get('/', async (_request, response) => {
    response.json({ libraries: await inventory.listLibraries() });
  });
  return router;
}
