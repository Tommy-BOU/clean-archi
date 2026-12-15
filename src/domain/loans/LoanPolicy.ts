export interface ActiveReservationOwner {
  id: string;
  userId: string;
}

export type LoanIssueDecision =
  | { allowed: true; reservationId?: string }
  | { allowed: false; reason: 'reserved-for-another-user' | 'unavailable' };

export function evaluateLoanIssue(input: {
  userId: string;
  availableCopies: number;
  activeReservations: ActiveReservationOwner[];
}): LoanIssueDecision {
  if (input.activeReservations.some((reservation) => reservation.userId !== input.userId)) {
    return { allowed: false, reason: 'reserved-for-another-user' };
  }
  const ownReservation = input.activeReservations[0];
  if (!ownReservation && input.availableCopies < 1) return { allowed: false, reason: 'unavailable' };
  return { allowed: true, ...(ownReservation ? { reservationId: ownReservation.id } : {}) };
}
