import type { UserProfile } from './Reservation';

export function reservationLimit(profile: UserProfile): number {
  return profile === 'teacher' ? 10 : 5;
}

export function canReserve(activeReservations: number, profile: UserProfile): boolean {
  return activeReservations < reservationLimit(profile);
}
