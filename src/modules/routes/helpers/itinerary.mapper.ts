import type { GeoLineStringDto } from '../../../common/dto/geo-line-string.dto';
import { encodeJourneyId } from '../../../common/helpers/journey-id.helper';
import { decodePolyline } from '../../../common/helpers/polyline.helper';
import type {
  OtpItinerary,
  OtpLeg,
  OtpPlace,
} from '../../otp/interfaces/otp-plan.interface';
import { fromOtpId } from '../../otp/otp-id.helper';
import { ROUTE_TYPE_BY_MODE } from '../../otp/otp-transit-mode.helper';
import type { IntermediateStopResponseDto } from '../dto/intermediate-stop-response.dto';
import type { PlaceResponseDto } from '../dto/place-response.dto';
import type { RouteResponseDto } from '../dto/route-response.dto';
import type {
  NonTransitStretchResponseDto,
  StretchResponseDto,
  TransitStretchResponseDto,
} from '../dto/stretch-response.dto';
import { StretchMode } from '../enums/stretch-mode.enum';
import { toAlerts } from './alert.mapper';
import type { OtpIdLookup } from './otp-id-lookup';
import { secondsBetween, toUtcIso } from './time.helper';

type Position = [number, number];

/** Why an itinerary was left out, for the log. */
export class UnsupportedItineraryError extends Error {}

/** Our mode for an OTP leg. Throws for a mode we do not offer. */
export function stretchModeOf(leg: OtpLeg): StretchMode {
  if (leg.transitLeg) return StretchMode.PUBLIC_TRANSPORT;
  switch (leg.mode) {
    case 'WALK':
      return StretchMode.WALK;
    case 'BICYCLE':
      return leg.rentedBike ? StretchMode.BIKE_SHARE : StretchMode.BIKE;
    case 'CAR':
      return StretchMode.CAR;
    default:
      throw new UnsupportedItineraryError(`leg mode ${leg.mode}`);
  }
}

const positionOf = (place: OtpPlace): Position => [place.lon, place.lat];

/** Hex `RRGGBB` → `#RRGGBB`, or null if missing or invalid. */
function toColor(hex: string | null): string | null {
  return hex && /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toUpperCase()}` : null;
}

const orNull = (text: string | null | undefined): string | null =>
  text ? text : null;

const timeOf = (time: OtpLeg['start']): string =>
  toUtcIso(time.estimated?.time ?? time.scheduledTime);

function geometryOf(legs: OtpLeg[]): GeoLineStringDto {
  const coordinates: Position[] = [];
  for (const leg of legs) {
    const points = leg.legGeometry?.points;
    const positions = points ? decodePolyline(points) : [];
    for (const position of positions) {
      const last = coordinates[coordinates.length - 1];
      // Consecutive legs share their joint: keep it once
      if (!last || last[0] !== position[0] || last[1] !== position[1]) {
        coordinates.push(position);
      }
    }
  }
  if (coordinates.length < 2) {
    // No usable shape: a straight line between the two ends
    return {
      type: 'LineString',
      coordinates: [
        positionOf(legs[0].from),
        positionOf(legs[legs.length - 1].to),
      ],
    };
  }
  return { type: 'LineString', coordinates };
}

interface PlaceContext {
  lookup: OtpIdLookup;
  /** Agency whose stop to prefer when several agencies share it. */
  agencyId: string | null;
  /** The very first `from` or the very last `to`: no name. */
  isEnd: boolean;
}

function toPlace(place: OtpPlace, context: PlaceContext): PlaceResponseDto {
  const station = place.vehicleRentalStation?.stationId;
  return {
    name: context.isEnd ? null : orNull(place.name),
    point: { type: 'Point', coordinates: positionOf(place) },
    stopId: place.stop
      ? context.lookup.stopId(place.stop.gtfsId, context.agencyId)
      : null,
    stationId: station ? context.lookup.stationId(station) : null,
    // OTP ids go out even when our own lookup finds nothing
    otpStopId: place.stop?.gtfsId ?? null,
    otpStationId: station ?? null,
  };
}

function toIntermediateStops(
  leg: OtpLeg,
  lookup: OtpIdLookup,
  agencyId: string | null,
): IntermediateStopResponseDto[] {
  return (leg.intermediatePlaces ?? []).flatMap((place) => {
    const stopSequence = place.stopPosition?.position;
    if (!place.stop || stopSequence == null) return [];
    const stopId = lookup.stopId(place.stop.gtfsId, agencyId);
    // A stop that is not in our database is left out: stopId is required
    if (!stopId) return [];
    return [
      {
        stopId,
        name: place.name ?? '',
        point: { type: 'Point', coordinates: positionOf(place) },
        stopSequence,
      },
    ];
  });
}

interface StretchContext {
  lookup: OtpIdLookup;
  sequence: number;
  from: PlaceResponseDto;
  to: PlaceResponseDto;
}

function toTransitStretch(
  leg: OtpLeg,
  agencyId: string | null,
  { lookup, sequence, from, to }: StretchContext,
): TransitStretchResponseDto {
  const transitMode = ROUTE_TYPE_BY_MODE[leg.route?.mode ?? leg.mode];
  if (!transitMode) {
    throw new UnsupportedItineraryError(`transit mode ${leg.mode}`);
  }
  const startTime = timeOf(leg.start);
  const endTime = timeOf(leg.end);
  const tripId =
    agencyId && leg.trip ? lookup.tripId(agencyId, leg.trip.gtfsId) : null;
  const tripSourceId = leg.trip ? fromOtpId(leg.trip.gtfsId)?.sourceId : null;

  return {
    sequence,
    mode: StretchMode.PUBLIC_TRANSPORT,
    otpMode: leg.mode,
    startTime,
    endTime,
    durationSeconds: secondsBetween(startTime, endTime),
    distanceMeters: Math.round(leg.distance ?? 0),
    from,
    to,
    geometry: geometryOf([leg]),
    transitMode,
    agencyId,
    agencyName: orNull(leg.agency?.name),
    routeId: leg.route ? lookup.routeId(leg.route.gtfsId) : null,
    lineShortName: orNull(leg.route?.shortName),
    lineLongName: orNull(leg.route?.longName),
    color: toColor(leg.route?.color ?? null),
    textColor: toColor(leg.route?.textColor ?? null),
    headsign: orNull(leg.headsign),
    tripId,
    otpTripId: leg.trip?.gtfsId ?? null,
    journeyId:
      tripId && tripSourceId && leg.serviceDate
        ? encodeJourneyId(tripSourceId, leg.serviceDate)
        : null,
    fromStopSequence: leg.from.stopPosition?.position ?? 0,
    toStopSequence: leg.to.stopPosition?.position ?? 0,
    numStops: (leg.intermediatePlaces?.length ?? 0) + 1,
    realtime: leg.start.estimated !== null || leg.end.estimated !== null,
    scheduledStartTime: toUtcIso(leg.start.scheduledTime),
    scheduledEndTime: toUtcIso(leg.end.scheduledTime),
    intermediateStops: toIntermediateStops(leg, lookup, agencyId),
    alerts: toAlerts(leg.alerts, lookup, Date.parse(startTime)),
  };
}

/**
 * One street stretch out of one or more consecutive legs. Only a direct
 * route (CAR, BIKE) merges several legs. Then `otpMode` is the mode of the
 * first leg that is not a walk (OTP adds short walks at the ends), and the
 * stretch's `from` and `to` are the `from` of the first leg and the `to`
 * of the last.
 */
function toStreetStretch(
  legs: OtpLeg[],
  mode: Exclude<StretchMode, StretchMode.PUBLIC_TRANSPORT>,
  { sequence, from, to }: StretchContext,
): NonTransitStretchResponseDto {
  const startTime = timeOf(legs[0].start);
  const endTime = timeOf(legs[legs.length - 1].end);
  return {
    sequence,
    mode,
    otpMode: (legs.find((leg) => leg.mode !== 'WALK') ?? legs[0]).mode,
    startTime,
    endTime,
    durationSeconds: secondsBetween(startTime, endTime),
    distanceMeters: Math.round(
      legs.reduce((total, leg) => total + (leg.distance ?? 0), 0),
    ),
    from,
    to,
    geometry: geometryOf(legs),
  };
}

/** Totals of a route out of its stretches. */
export function toRouteResponse(
  stretches: StretchResponseDto[],
): RouteResponseDto {
  const first = stretches[0];
  const last = stretches[stretches.length - 1];
  const transit = stretches.filter(
    (stretch) => stretch.mode === StretchMode.PUBLIC_TRANSPORT,
  ).length;
  return {
    startTime: first.startTime,
    endTime: last.endTime,
    durationSeconds: secondsBetween(first.startTime, last.endTime),
    distanceMeters: stretches.reduce(
      (total, stretch) => total + stretch.distanceMeters,
      0,
    ),
    walkDistanceMeters: stretches
      .filter((stretch) => stretch.mode === StretchMode.WALK)
      .reduce((total, stretch) => total + stretch.distanceMeters, 0),
    transfers: Math.max(0, transit - 1),
    stretches,
  };
}

/**
 * An OTP itinerary as a route. With `directMode` (CAR, BIKE) it is a single
 * stretch of that mode from the origin to the destination, whatever legs OTP
 * split it into. Throws UnsupportedItineraryError for a leg we cannot show.
 */
export function toRoute(
  itinerary: OtpItinerary,
  lookup: OtpIdLookup,
  directMode?: StretchMode.CAR | StretchMode.BIKE,
): RouteResponseDto {
  const legs = itinerary.legs.filter((leg): leg is OtpLeg => leg !== null);
  if (legs.length === 0) {
    throw new UnsupportedItineraryError('no legs');
  }
  const lastIndex = legs.length - 1;

  if (directMode) {
    const context = { lookup, agencyId: null, isEnd: true };
    return toRouteResponse([
      toStreetStretch(legs, directMode, {
        lookup,
        sequence: 0,
        from: toPlace(legs[0].from, context),
        to: toPlace(legs[lastIndex].to, context),
      }),
    ]);
  }

  const agencyIds = legs.map((leg) =>
    leg.transitLeg && leg.agency ? lookup.agencyId(leg.agency.gtfsId) : null,
  );
  const stretches = legs.map((leg, index): StretchResponseDto => {
    const mode = stretchModeOf(leg);
    const agencyId = agencyIds[index];
    const context: StretchContext = {
      lookup,
      sequence: index,
      // A walk to or from a stop takes the agency of the vehicle there
      from: toPlace(leg.from, {
        lookup,
        agencyId: agencyId ?? agencyIds[index - 1] ?? null,
        isEnd: index === 0,
      }),
      to: toPlace(leg.to, {
        lookup,
        agencyId: agencyId ?? agencyIds[index + 1] ?? null,
        isEnd: index === lastIndex,
      }),
    };
    return mode === StretchMode.PUBLIC_TRANSPORT
      ? toTransitStretch(leg, agencyId, context)
      : toStreetStretch([leg], mode, context);
  });
  return toRouteResponse(stretches);
}
