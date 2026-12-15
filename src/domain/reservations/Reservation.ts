export type UserProfile = 'student' | 'teacher';

export interface Reservation {
  id: string;
  userId: string;
  documentId: string;
  profile: UserProfile;
  active: boolean;
  createdAt: string;
}

export function createReservation(input: {
  userId: string;
  documentId: string;
  profile: UserProfile;
}): Reservation {
  return {
    id: crypto.randomUUID(),
    ...input,
    active: true,
    createdAt: new Date().toISOString(),
  };
}
