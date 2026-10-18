export enum TRoute {
  TRAM = 'TRAM',
  SUBWAY = 'SUBWAY',
  RAIL = 'RAIL',
  BUS = 'BUS',
  FERRY = 'FERRY',
  CABLE_TRAM = 'CABLE_TRAM',
  AERIAL_LIFT = 'AERIAL_LIFT',
  FUNICULAR = 'FUNICULAR',
  TROLLEYBUS = 'TROLLEYBUS',
  MONORAIL = 'MONORAIL',
}

/** GTFS `routes.txt` `route_type` code of each value, for the importer. */
export const GTFS_ROUTE_TYPE: Readonly<Record<TRoute, number>> = {
  [TRoute.TRAM]: 0,
  [TRoute.SUBWAY]: 1,
  [TRoute.RAIL]: 2,
  [TRoute.BUS]: 3,
  [TRoute.FERRY]: 4,
  [TRoute.CABLE_TRAM]: 5,
  [TRoute.AERIAL_LIFT]: 6,
  [TRoute.FUNICULAR]: 7,
  [TRoute.TROLLEYBUS]: 11,
  [TRoute.MONORAIL]: 12,
};
