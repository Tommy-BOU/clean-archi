import type { UserProfile } from '../users/User';
export type { UserProfile } from '../users/User';

export interface Reservation {
  id: string;
  userId: string;
  documentId: string;
  libraryId: string;
  profile: UserProfile;
  active: boolean;
  createdAt: string;
  loanId?: string;
}

export function createReservation(input: {
  userId: string;
  documentId: string;
  libraryId: string;
  profile: UserProfile;
}): Reservation {
  return {
    id: crypto.randomUUID(),
    ...input,
    active: true,
    createdAt: new Date().toISOString(),
  };
}
