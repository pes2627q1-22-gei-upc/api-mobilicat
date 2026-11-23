import { TRoute } from '../../database/enums';

/** OTP TransitMode → our route type. Modes without one map to undefined. */
export const ROUTE_TYPE_BY_MODE: Readonly<Record<string, TRoute>> = {
  TRAM: TRoute.TRAM,
  SUBWAY: TRoute.SUBWAY,
  RAIL: TRoute.RAIL,
  BUS: TRoute.BUS,
  COACH: TRoute.BUS,
  FERRY: TRoute.FERRY,
  CABLE_CAR: TRoute.CABLE_TRAM,
  GONDOLA: TRoute.AERIAL_LIFT,
  FUNICULAR: TRoute.FUNICULAR,
  TROLLEYBUS: TRoute.TROLLEYBUS,
  MONORAIL: TRoute.MONORAIL,
};
