/** What to do with a reported content. */
export enum ReportDecision {
  /** Takes it out of the app. Its reports end up RESOLVED. */
  REMOVE = 'REMOVE',
  /** Leaves it as it is. Its reports end up DISMISSED. */
  KEEP = 'KEEP',
}
