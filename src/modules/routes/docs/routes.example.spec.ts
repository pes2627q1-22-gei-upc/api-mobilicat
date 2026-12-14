import { type RouteResponseDto } from '../dto/route-response.dto';
import { type TransitStretchResponseDto } from '../dto/stretch-response.dto';
import { StretchMode } from '../enums/stretch-mode.enum';
import { reliabilityOf } from '../helpers/reliability.helper';
import { ROUTES_EXAMPLE } from './routes.example';

// The example is the first thing a reader of the docs sees, so it must obey
// every rule the descriptions state.

const seconds = (from: string, to: string): number =>
  (Date.parse(to) - Date.parse(from)) / 1000;

const sum = (values: number[]): number =>
  values.reduce((total, value) => total + value, 0);

const transitOf = (route: RouteResponseDto): TransitStretchResponseDto[] =>
  route.stretches.filter(
    (stretch): stretch is TransitStretchResponseDto =>
      stretch.mode === StretchMode.PUBLIC_TRANSPORT,
  );

describe('ROUTES_EXAMPLE', () => {
  const { routes } = ROUTES_EXAMPLE;

  it('shows every kind of stretch', () => {
    const modes = new Set(
      routes.flatMap((route) => route.stretches.map((s) => s.mode)),
    );
    expect(modes).toEqual(
      new Set([
        StretchMode.WALK,
        StretchMode.PUBLIC_TRANSPORT,
        StretchMode.BIKE_SHARE,
        StretchMode.CAR,
      ]),
    );
    const transit = routes.flatMap(transitOf);
    expect(new Set(transit.map((s) => s.realtime))).toEqual(
      new Set([false, true]),
    );
  });

  it('orders the routes by arrival plus congestion penalty, then transfers, then walking (DEPART_AT)', () => {
    const arrival = (route: RouteResponseDto) =>
      Date.parse(route.endTime) + (route.congestionPenaltyMin ?? 0) * 60_000;
    const sorted = [...routes].sort(
      (a, b) =>
        arrival(a) - arrival(b) ||
        a.transfers - b.transfers ||
        a.walkDistanceMeters - b.walkDistanceMeters,
    );
    expect(routes).toEqual(sorted);
  });

  describe.each(routes.map((route, index) => [index, route] as const))(
    'route %i',
    (_index, route) => {
      const { stretches } = route;
      const first = stretches[0];
      const last = stretches[stretches.length - 1];

      it('has totals that match its stretches', () => {
        expect(route.startTime).toBe(first.startTime);
        expect(route.endTime).toBe(last.endTime);
        expect(route.durationSeconds).toBe(
          seconds(route.startTime, route.endTime),
        );
        expect(route.distanceMeters).toBe(
          sum(stretches.map((s) => s.distanceMeters)),
        );
        expect(route.walkDistanceMeters).toBe(
          sum(
            stretches
              .filter((s) => s.mode === StretchMode.WALK)
              .map((s) => s.distanceMeters),
          ),
        );
        expect(route.transfers).toBe(Math.max(transitOf(route).length - 1, 0));
      });

      it('has the reliability that its stretches give', () => {
        // 9 of every 10 departures on time, 70 seconds late as usual
        const delays = [...Array<number>(9).fill(70), 600];
        expect(route.reliability).toEqual(
          reliabilityOf(stretches, () => delays, []),
        );
      });

      it('chains its stretches in order without overlapping', () => {
        stretches.forEach((stretch, i) => {
          expect(stretch.sequence).toBe(i);
          expect(stretch.durationSeconds).toBe(
            seconds(stretch.startTime, stretch.endTime),
          );
          const { coordinates } = stretch.geometry;
          expect(coordinates.length).toBeGreaterThanOrEqual(2);
          expect(coordinates[0]).toEqual(stretch.from.point.coordinates);
          expect(coordinates[coordinates.length - 1]).toEqual(
            stretch.to.point.coordinates,
          );
          expect(stretch.from.stopId && stretch.from.stationId).toBeFalsy();
          const next = stretches[i + 1];
          if (next) {
            expect(next.from).toEqual(stretch.to);
            expect(
              seconds(stretch.endTime, next.startTime),
            ).toBeGreaterThanOrEqual(0);
          }
        });
        expect(first.from.name).toBeNull();
        expect(last.to.name).toBeNull();
      });

      it('goes door to door in a single stretch by car or own bike', () => {
        const doorToDoor = [StretchMode.CAR, StretchMode.BIKE];
        if (stretches.some((s) => doorToDoor.includes(s.mode))) {
          expect(stretches).toHaveLength(1);
        }
      });

      it('picks up and returns shared bikes at docking stations', () => {
        for (const stretch of stretches) {
          const atStations =
            stretch.from.stationId !== null && stretch.to.stationId !== null;
          expect(atStations).toBe(stretch.mode === StretchMode.BIKE_SHARE);
        }
      });

      it('keeps public transport stretches consistent', () => {
        for (const stretch of transitOf(route)) {
          expect(stretch.toStopSequence).toBeGreaterThan(
            stretch.fromStopSequence,
          );
          expect(stretch.numStops).toBe(stretch.intermediateStops.length + 1);
          let previous = stretch.fromStopSequence;
          for (const stop of stretch.intermediateStops) {
            expect(stop.stopSequence).toBeGreaterThan(previous);
            previous = stop.stopSequence;
          }
          expect(previous).toBeLessThan(stretch.toStopSequence);
          if (!stretch.realtime) {
            expect(stretch.scheduledStartTime).toBe(stretch.startTime);
            expect(stretch.scheduledEndTime).toBe(stretch.endTime);
          }
        }
      });

      it('shows congestion only around public transport', () => {
        const transit = transitOf(route);
        if (transit.length === 0) {
          expect(route.congestionLevel).toBeUndefined();
          expect(route.congestionPenaltyMin).toBeUndefined();
        }
        // A transfer is one place: both sides show the same congestion
        transit.slice(1).forEach((stretch, k) => {
          expect(stretch.boardingCongestion).toEqual(
            transit[k].alightingCongestion,
          );
        });
      });

      it('lists each alert once per stretch, about lines and stops', () => {
        expect(route).not.toHaveProperty('alerts');
        for (const stretch of transitOf(route)) {
          const ids = stretch.alerts.map((alert) => alert.id);
          expect(ids).toEqual([...new Set(ids)]);
          for (const alert of stretch.alerts) {
            expect(alert.routeIds).toEqual([...new Set(alert.routeIds)]);
            expect(alert.stopIds).toEqual([...new Set(alert.stopIds)]);
          }
        }
      });
    },
  );
});
