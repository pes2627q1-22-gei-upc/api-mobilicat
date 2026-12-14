import {
  type RoutesBadRequestResponseDto,
  type RoutesServiceUnavailableResponseDto,
} from '../dto/error-response.dto';
import { AllowedTransitMode } from '../enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../enums/routing-preference.enum';
import { StretchMode } from '../enums/stretch-mode.enum';
import { ROUTES_MAX_LIMIT } from '../dto/routes-query.dto';

// Example error answers of GET /routes for the Swagger docs. Each 400 keeps
// the query that causes it, and routes-errors.example.spec.ts checks that the
// query really gives that body.

export interface BadRequestExample {
  summary: string;
  query: Record<string, string>;
  value: RoutesBadRequestResponseDto;
}

const FROM = '41.3851,2.1734';
const TO = '41.4036,2.1744';

const pointMessage = (name: 'from' | 'to') =>
  `${name} must be "lat,lon" in decimal degrees (lat -90 to 90, lon -180 to 180)`;

const badRequest = (
  summary: string,
  query: Record<string, string>,
  ...message: string[]
): BadRequestExample => ({
  summary,
  query,
  value: { statusCode: 400, error: 'Bad Request', message },
});

export const BAD_REQUEST_EXAMPLES: Record<string, BadRequestExample> = {
  missingPoints: badRequest(
    'from and to missing',
    {},
    pointMessage('from'),
    pointMessage('to'),
  ),
  malformedPoint: badRequest(
    'from malformed or out of range (from=91,2.17)',
    { from: '91,2.17', to: TO },
    pointMessage('from'),
  ),
  timeWithoutOffset: badRequest(
    'time without a UTC offset (time=2026-11-12T08:30:00)',
    { from: FROM, to: TO, time: '2026-11-12T08:30:00' },
    'time must include a UTC offset',
  ),
  targetArrivalWithoutOffset: badRequest(
    'targetArrival without a UTC offset (targetArrival=2026-11-12T09:00:00)',
    { from: FROM, to: TO, targetArrival: '2026-11-12T09:00:00' },
    'targetArrival must include a UTC offset',
  ),
  unknownTimePreference: badRequest(
    'Unknown timePreference (timePreference=NOW)',
    { from: FROM, to: TO, timePreference: 'NOW' },
    'timePreference must be one of the following values: ARRIVE_BY, DEPART_AT',
  ),
  unknownMode: badRequest(
    'Unknown value in modes (modes=WALK,PLANE)',
    { from: FROM, to: TO, modes: 'WALK,PLANE' },
    'each value in modes must be one of the following values: ' +
      Object.values(StretchMode).join(', '),
  ),
  repeatedMode: badRequest(
    'Repeated value in modes (modes=WALK,WALK)',
    { from: FROM, to: TO, modes: 'WALK,WALK' },
    'modes must not repeat a value',
  ),
  emptyModes: badRequest(
    'Empty modes (modes=)',
    { from: FROM, to: TO, modes: '' },
    'modes should not be empty',
  ),
  unknownRoutingPreference: badRequest(
    'Unknown routingPreference (routingPreference=CHEAPEST)',
    { from: FROM, to: TO, routingPreference: 'CHEAPEST' },
    'routingPreference must be one of the following values: ' +
      Object.values(RoutingPreference).join(', '),
  ),
  unknownTransitMode: badRequest(
    'Unknown value in transitModes (transitModes=BUS,WALK)',
    { from: FROM, to: TO, transitModes: 'BUS,WALK' },
    'each value in transitModes must be one of the following values: ' +
      Object.values(AllowedTransitMode).join(', '),
  ),
  wheelchairNotBoolean: badRequest(
    'wheelchair not true or false (wheelchair=yes)',
    { from: FROM, to: TO, wheelchair: 'yes' },
    'wheelchair must be a boolean value',
  ),
  limitOutOfRange: badRequest(
    `limit out of range (limit=${ROUTES_MAX_LIMIT + 1})`,
    { from: FROM, to: TO, limit: String(ROUTES_MAX_LIMIT + 1) },
    `limit must not be greater than ${ROUTES_MAX_LIMIT}`,
  ),
  limitNotInteger: badRequest(
    'limit not an integer (limit=1.5)',
    { from: FROM, to: TO, limit: '1.5' },
    'limit must be an integer number',
  ),
  severalErrors: badRequest(
    'Several errors at once (to=abc&limit=0)',
    { from: FROM, to: 'abc', limit: '0' },
    pointMessage('to'),
    'limit must not be less than 1',
  ),
};

export const SERVICE_UNAVAILABLE_EXAMPLE: RoutesServiceUnavailableResponseDto =
  {
    statusCode: 503,
    error: 'Service Unavailable',
    message: 'The route planner is not available',
  };
