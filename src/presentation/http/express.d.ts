import type { User } from '../../domain/users/User';

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export {};
