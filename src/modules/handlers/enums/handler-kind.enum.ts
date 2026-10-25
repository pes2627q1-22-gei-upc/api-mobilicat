/** Kind of data a handler loads. */
export enum HandlerKind {
  /** Static GTFS feed: agencies, lines, stops, trips, shapes and calendars. */
  GTFS = 'GTFS',
  /** GTFS Realtime: vehicle positions and trip updates. */
  GTFS_RT = 'GTFS_RT',
  /** GBFS 2.3: docking stations and their status. */
  GBFS = 'GBFS',
  /** Operator-specific REST API, e.g. TMB. */
  REST = 'REST',
}
