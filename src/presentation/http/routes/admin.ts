import { Router } from 'express';
import type { AuthRepository } from '../../../application/auth/AuthRepository';
import type { RequestHandler } from 'express';
import { publicUser } from '../../../domain/users/User';

export function createAdminRouter(repository: AuthRepository, requireUser: RequestHandler, requireAdmin: RequestHandler): Router {
  const router = Router();
  router.use(requireUser, requireAdmin);

  router.get('/users', async (_request, response) => {
    const users = await repository.listUsers();
    response.json({ users: users.map(publicUser) });
  });

  router.patch('/users/:id/role', async (request, response) => {
    const role = request.body?.role;
    if (role !== 'member' && role !== 'admin') {
      response.status(400).json({ error: 'Le rôle doit être member ou admin.' });
      return;
    }
    const result = await repository.assignRole(request.params.id, role);
    if (result === 'not-found') {
      response.status(404).json({ error: 'Compte introuvable.' });
      return;
    }
    if (result === 'last-admin') {
      response.status(409).json({ error: 'Le dernier administrateur ne peut pas perdre ce rôle.' });
      return;
    }
    const user = await repository.findById(request.params.id);
    response.json({ user: user ? publicUser(user) : null });
  });

  return router;
}
