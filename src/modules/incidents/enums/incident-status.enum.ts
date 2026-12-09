/**
 * State of an incident. It is not stored: it follows from its dates and the
 * current time (see incident-validity.helper.ts).
 */
export enum IncidentStatus {
  /** Starts later (a planned cut). */
  SCHEDULED = 'SCHEDULED',
  /** Happening now. */
  ACTIVE = 'ACTIVE',
  /** Ended, or closed by its author. */
  EXPIRED = 'EXPIRED',
}
