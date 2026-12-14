/** What can go wrong in an active route. */
export enum AffectationType {
  /** A trip of the route runs late. */
  DELAY = 'DELAY',
  /** A trip of the route does not run, or skips one of its stops. */
  CANCELLATION = 'CANCELLATION',
  /** Service alert of the operator. */
  ALERT = 'ALERT',
  /** Incident of the app, reported by a user or official. */
  INCIDENT = 'INCIDENT',
}
