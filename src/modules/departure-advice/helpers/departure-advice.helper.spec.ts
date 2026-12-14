import type { RouteResponseDto } from '../../routes/dto/route-response.dto';
import type { StretchResponseDto } from '../../routes/dto/stretch-response.dto';
import { StretchMode } from '../../routes/enums/stretch-mode.enum';
import { departureAdviceOf, nextDepartures } from './departure-advice.helper';

const NOW = Date.parse('2026-12-15T08:00:00Z');
const at = (time: string) => `2026-12-15T${time}Z`;

const walk = (durationSeconds: number, distanceMeters = 300) =>
  ({
    mode: StretchMode.WALK,
    durationSeconds,
    distanceMeters,
  }) as StretchResponseDto;

const vehicle = (startTime: string, overrides: object = {}) =>
  ({
    mode: StretchMode.PUBLIC_TRANSPORT,
    startTime: at(startTime),
    scheduledStartTime: at(startTime),
    durationSeconds: 600,
    distanceMeters: 4000,
    routeId: 'l3',
    lineShortName: 'L3',
    headsign: 'Zona Universitària',
    realtime: false,
    expectedDelay: null,
    from: { name: 'Passeig de Gràcia', stopId: 'pg' },
    ...overrides,
  }) as StretchResponseDto;

const route = (endTime: string, ...stretches: StretchResponseDto[]) =>
  ({ endTime: at(endTime), stretches }) as RouteResponseDto;

describe('departureAdviceOf', () => {
  it('takes the walk and a minute to spare off the departure', () => {
    const advice = departureAdviceOf(
      route('08:30:00', walk(240, 310), vehicle('08:10:00'), walk(60)),
      NOW,
    );

    expect(advice).toMatchObject({
      leaveAt: at('08:05:00'),
      walkSeconds: 240,
      walkDistanceMeters: 310,
      departureTime: at('08:10:00'),
      arrivalTime: at('08:30:00'),
      lineShortName: 'L3',
      stop: { name: 'Passeig de Gràcia' },
    });
  });

  it('follows the live departure, not the timetable', () => {
    const advice = departureAdviceOf(
      route(
        '08:30:00',
        walk(240),
        vehicle('08:13:00', {
          scheduledStartTime: at('08:10:00'),
          realtime: true,
        }),
      ),
      NOW,
    );

    expect(advice).toMatchObject({
      leaveAt: at('08:08:00'),
      scheduledDepartureTime: at('08:10:00'),
      realtime: true,
    });
  });

  it('does not leave later because of the usual delay', () => {
    const advice = departureAdviceOf(
      route(
        '08:30:00',
        walk(240),
        vehicle('08:10:00', { expectedDelay: { seconds: 300 } }),
      ),
      NOW,
    );

    expect(advice?.leaveAt).toBe(at('08:05:00'));
  });

  it('counts only the walk before the first vehicle', () => {
    const advice = departureAdviceOf(
      route(
        '08:40:00',
        walk(240),
        vehicle('08:10:00'),
        walk(120),
        vehicle('08:25:00', { lineShortName: 'L5' }),
      ),
      NOW,
    );

    expect(advice).toMatchObject({ walkSeconds: 240, lineShortName: 'L3' });
  });

  it('works at the stop itself, with no walk', () => {
    expect(
      departureAdviceOf(route('08:30:00', vehicle('08:10:00')), NOW),
    ).toMatchObject({ leaveAt: at('08:09:00'), walkSeconds: 0 });
  });

  it.each([
    ['08:04:30', 'without time for the whole margin'],
    ['08:04:00', 'with just the time to walk'],
  ])('says to leave now for %s, %s', (departure) => {
    expect(
      departureAdviceOf(route('08:30:00', walk(240), vehicle(departure)), NOW)
        ?.leaveAt,
    ).toBe(at('08:00:00'));
  });

  it('is null for a vehicle the user can no longer catch', () => {
    expect(
      departureAdviceOf(route('08:30:00', walk(240), vehicle('08:03:59')), NOW),
    ).toBeNull();
  });

  it('is null for a route with no vehicle', () => {
    expect(departureAdviceOf(route('08:30:00', walk(1800)), NOW)).toBeNull();
  });
});

describe('nextDepartures', () => {
  it('gives the first to leave for first, up to the limit', () => {
    const routes = ['08:30:00', '08:10:00', '08:20:00'].map((time) =>
      route('09:00:00', walk(240), vehicle(time)),
    );

    expect(
      nextDepartures(routes, NOW, 2).map(({ departureTime }) => departureTime),
    ).toEqual([at('08:10:00'), at('08:20:00')]);
  });

  it('keeps the earliest arrival of the routes with the same vehicle', () => {
    const departures = nextDepartures(
      [
        route('08:50:00', walk(240), vehicle('08:10:00')),
        route('08:40:00', walk(240), vehicle('08:10:00')),
      ],
      NOW,
      3,
    );

    expect(departures.map(({ arrivalTime }) => arrivalTime)).toEqual([
      at('08:40:00'),
    ]);
  });

  it('tells lines, directions and stops apart', () => {
    const departures = nextDepartures(
      [
        {},
        { routeId: 'l5' },
        { headsign: 'Trinitat Nova' },
        { from: { name: 'Diagonal', stopId: 'dg' } },
      ].map((overrides) =>
        route('08:40:00', walk(240), vehicle('08:10:00', overrides)),
      ),
      NOW,
      5,
    );

    expect(departures).toHaveLength(4);
  });

  it('is empty when there is nothing to catch', () => {
    expect(nextDepartures([route('08:30:00', walk(1800))], NOW, 3)).toEqual([]);
  });
});
