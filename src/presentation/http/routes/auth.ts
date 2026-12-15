import { randomBytes, randomUUID } from 'node:crypto';
import { Router } from 'express';
import type { AuthRepository } from '../../../application/auth/AuthRepository';
import type { UserProfile } from '../../../domain/users/User';
import { createPasswordHash, verifyPassword } from '../../../infrastructure/security/passwords';
import {
  clearSessionCookie,
  createRequireUser,
  hashSessionToken,
  readSessionToken,
  writeSessionCookie,
} from '../middleware/authentication';

const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

export function createAuthRouter(repository: AuthRepository): Router {
  const router = Router();
  const requireUser = createRequireUser(repository);

  router.post('/register', async (request, response) => {
    const body = request.body ?? {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = normalizeEmail(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    const profile = body.profile;

    if (name.length < 2 || name.length > 80 || !isValidEmail(email)
      || password.length < 10 || password.length > 128 || !isProfile(profile)) {
      response.status(400).json({
        error: 'Nom (2 à 80 caractères), adresse e-mail valide, mot de passe (10 caractères minimum) et profil requis.',
      });
      return;
    }

    const passwordData = await createPasswordHash(password);
    const user = {
      id: randomUUID(),
      name,
      email,
      profile,
      role: 'member' as const,
      createdAt: new Date().toISOString(),
      passwordSalt: passwordData.salt,
      passwordHash: passwordData.hash,
    };
    if (!await repository.createUser(user)) {
      response.status(409).json({ error: 'Un compte utilise déjà cette adresse e-mail.' });
      return;
    }

    const token = await createSession(repository, user.id);
    response.setHeader('Set-Cookie', writeSessionCookie(token));
    response.status(201).json({ user: publicAccount(user) });
  });

  router.post('/login', async (request, response) => {
    const email = normalizeEmail(request.body?.email);
    const password = typeof request.body?.password === 'string' ? request.body.password : '';
    if (!email || !password) {
      response.status(400).json({ error: 'Adresse e-mail et mot de passe requis.' });
      return;
    }

    const user = await repository.findByEmail(email);
    if (!user || !await verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      response.status(401).json({ error: 'Adresse e-mail ou mot de passe incorrect.' });
      return;
    }

    const token = await createSession(repository, user.id);
    response.setHeader('Set-Cookie', writeSessionCookie(token));
    response.json({ user: publicAccount(user) });
  });

  router.post('/logout', async (request, response) => {
    const token = readSessionToken(request.headers.cookie);
    if (token) await repository.deleteSession(hashSessionToken(token));
    response.setHeader('Set-Cookie', clearSessionCookie());
    response.status(204).end();
  });

  router.get('/me', requireUser, (request, response) => {
    response.json({ user: request.user });
  });

  return router;
}

export async function createBootstrapAdmin(
  repository: AuthRepository,
  input: { email?: string; password?: string; name?: string },
): Promise<void> {
  const email = normalizeEmail(input.email);
  const password = input.password ?? '';
  if (!email && !password) return;
  if (!isValidEmail(email) || password.length < 16) {
    throw new Error('Configure BOOTSTRAP_ADMIN_EMAIL et un BOOTSTRAP_ADMIN_PASSWORD d’au moins 16 caractères.');
  }

  const existing = await repository.findByEmail(email);
  if (existing) {
    if (existing.role !== 'admin' && !await repository.hasAdmin()) {
      await repository.assignRole(existing.id, 'admin');
      console.log('Le compte configuré pour le bootstrap a reçu le rôle administrateur.');
    }
    return;
  }
  if (await repository.hasAdmin()) return;

  const passwordData = await createPasswordHash(password);
  const created = await repository.createUser({
    id: randomUUID(),
    name: (input.name ?? 'Administrateur bibliothèque').trim(),
    email,
    profile: 'teacher',
    role: 'admin',
    createdAt: new Date().toISOString(),
    passwordSalt: passwordData.salt,
    passwordHash: passwordData.hash,
  });
  if (created) console.log('Compte administrateur initial créé à partir de la configuration.');
}

async function createSession(repository: AuthRepository, userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await repository.saveSession({
    tokenHash: hashSessionToken(token),
    userId,
    expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS).toISOString(),
  });
  return token;
}

function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isProfile(value: unknown): value is UserProfile {
  return value === 'student' || value === 'teacher';
}

function publicAccount(user: {
  id: string; name: string; email: string; profile: UserProfile; role: 'member' | 'admin'; createdAt: string;
}) {
  return { id: user.id, name: user.name, email: user.email, profile: user.profile, role: user.role, createdAt: user.createdAt };
}
