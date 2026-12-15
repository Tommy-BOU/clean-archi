import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { AuthRepository } from '../../../application/auth/AuthRepository';
import { publicUser } from '../../../domain/users/User';

export const SESSION_COOKIE = 'mediatheque_session';

export function readSessionToken(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  const entry = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return entry ? entry.slice(SESSION_COOKIE.length + 1) || null : null;
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function writeSessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

export function clearSessionCookie(): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

export function createRequireUser(repository: AuthRepository): RequestHandler {
  return async (request, response, next) => {
    const token = readSessionToken(request.headers.cookie);
    if (!token) {
      response.status(401).json({ error: 'Connectez-vous pour continuer.' });
      return;
    }

    const tokenHash = hashSessionToken(token);
    const session = await repository.findSession(tokenHash);
    if (!session) {
      response.status(401).json({ error: 'Votre session a expiré. Connectez-vous à nouveau.' });
      return;
    }
    if (Date.parse(session.expiresAt) <= Date.now()) {
      await repository.deleteSession(tokenHash);
      response.status(401).json({ error: 'Votre session a expiré. Connectez-vous à nouveau.' });
      return;
    }

    const user = await repository.findById(session.userId);
    if (!user) {
      await repository.deleteSession(tokenHash);
      response.status(401).json({ error: 'Compte introuvable. Connectez-vous à nouveau.' });
      return;
    }
    request.user = publicUser(user);
    next();
  };
}

export const requireAdmin: RequestHandler = (request, response, next) => {
  if (request.user?.role !== 'admin') {
    response.status(403).json({ error: 'Cette action est réservée aux administrateurs.' });
    return;
  }
  next();
};
