/**
 * Kinds of public transport the user can allow in GET /routes. Coarser than
 * `TRoute` (the kind of vehicle of each line in the response): the less
 * common kinds go with the closest one, e.g. trolleybuses with `BUS`.
 */
export enum AllowedTransitMode {
  SUBWAY = 'SUBWAY',
  BUS = 'BUS',
  RAIL = 'RAIL',
  TRAM = 'TRAM',
  FUNICULAR = 'FUNICULAR',
  FERRY = 'FERRY',
}
