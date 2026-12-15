import { TStretchMode } from '../../../database/enums';

// The modes of the planner, and ours (BIKE, BIKE_SHARE, PUBLIC_TRANSPORT) as they come
// in `/routes`
export const OTP_MODES = {
  WALK: TStretchMode.WALK,
  BIKE: TStretchMode.BIKE,
  BIKE_SHARE: TStretchMode.BIKE,
  PUBLIC_TRANSPORT: TStretchMode.PUBLIC_TRANSPORT,
  BICYCLE: TStretchMode.BIKE,
  SCOOTER: TStretchMode.BIKE,
  CAR: TStretchMode.CAR,
  BUS: TStretchMode.PUBLIC_TRANSPORT,
  COACH: TStretchMode.PUBLIC_TRANSPORT,
  TROLLEYBUS: TStretchMode.PUBLIC_TRANSPORT,
  RAIL: TStretchMode.PUBLIC_TRANSPORT,
  SUBWAY: TStretchMode.PUBLIC_TRANSPORT,
  MONORAIL: TStretchMode.PUBLIC_TRANSPORT,
  TRAM: TStretchMode.PUBLIC_TRANSPORT,
  FERRY: TStretchMode.PUBLIC_TRANSPORT,
  FUNICULAR: TStretchMode.PUBLIC_TRANSPORT,
  CABLE_CAR: TStretchMode.PUBLIC_TRANSPORT,
  GONDOLA: TStretchMode.PUBLIC_TRANSPORT,
} as const;

export type OtpMode = keyof typeof OTP_MODES;
