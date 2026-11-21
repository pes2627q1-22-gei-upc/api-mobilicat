/**
 * Means of transport of a stretch in GET /routes. Unlike `TStretchMode` (the
 * stretches the user saves), it tells the user's own bike (`BIKE`) apart
 * from a shared one (`BIKE_SHARE`).
 */
export enum StretchMode {
  WALK = 'WALK',
  BIKE = 'BIKE',
  BIKE_SHARE = 'BIKE_SHARE',
  CAR = 'CAR',
  PUBLIC_TRANSPORT = 'PUBLIC_TRANSPORT',
}
