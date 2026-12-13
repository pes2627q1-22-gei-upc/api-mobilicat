/** What an administrator decided about an incident reported by a user. */
export enum TIncidentValidation {
  /** Not reviewed. */
  UNCONFIRMED = 'UNCONFIRMED',
  CONFIRMED = 'CONFIRMED',
  /** It is not true: it is not shown in the app. */
  DISMISSED = 'DISMISSED',
}
