/** State of the realtime data behind a board. */
export enum RealtimeStatus {
  LIVE = 'LIVE',
  /** The last update is older than the handler's staleAfterSeconds. */
  STALE = 'STALE',
  /** The agency has no realtime feed. */
  UNAVAILABLE = 'UNAVAILABLE',
}
