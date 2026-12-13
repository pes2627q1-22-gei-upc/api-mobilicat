/** How much a route can be trusted to go as planned. */
export enum ReliabilityLevel {
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

/** What the reliability of a route depends on. */
export enum ReliabilityFactor {
  PUNCTUALITY = 'PUNCTUALITY',
  TRANSFERS = 'TRANSFERS',
  TRANSFER_MARGIN = 'TRANSFER_MARGIN',
  INCIDENTS = 'INCIDENTS',
}
