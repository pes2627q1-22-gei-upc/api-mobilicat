import { TStretchMode } from '../../../database/enums';

export const OTP_MODES = {
  WALK: TStretchMode.WALK,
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
