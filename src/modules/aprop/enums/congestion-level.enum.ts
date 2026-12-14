/**
 * How crowded a place is expected to be, as AProp! rates its
 * `congestion_factor`: LOW below 0.4, MEDIUM from 0.4 to below 0.7, HIGH
 * from 0.7.
 */
export enum CongestionLevel {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}
