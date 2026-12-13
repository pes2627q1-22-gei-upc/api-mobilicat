import {
  TDataSource,
  TIncidentValidation,
  TRoute,
} from '../../../database/enums';
import { ROUTES_EXAMPLE } from '../docs/routes.example';
import type { AlertResponseDto } from '../dto/alert-response.dto';
import type {
  StretchResponseDto,
  TransitStretchResponseDto,
} from '../dto/stretch-response.dto';
import { AlertEffect } from '../enums/alert-effect.enum';
import { ReliabilityFactor, ReliabilityLevel } from '../enums/reliability.enum';
import { type RouteIncident, reliabilityOf } from './reliability.helper';

// Walk, L4 (live, arrives 07:44:30), 3 min walk, L5 (07:50:00), walk
const EXAMPLE = ROUTES_EXAMPLE.routes[1].stretches;

const change = (
  index: number,
  changes: Partial<TransitStretchResponseDto>,
  stretches = EXAMPLE,
): StretchResponseDto[] =>
  stretches.map((stretch, i) =>
    i === index
      ? (Object.assign({}, stretch, changes) as StretchResponseDto)
      : stretch,
  );

/** The example without alerts. */
const CALM = change(1, { alerts: [] }, change(3, { alerts: [] }));
const L4 = CALM[1] as TransitStretchResponseDto;

const noHistory = () => null;
const delays = (...values: number[]) => values;

const incident = (changes: Partial<RouteIncident> = {}): RouteIncident => ({
  incidentId: 'i1',
  routeId: L4.routeId,
  locationId: null,
  source: TDataSource.COMMUNITY,
  validation: TIncidentValidation.UNCONFIRMED,
  startsAt: new Date('2026-11-12T07:00:00Z'),
  endsAt: null,
  ...changes,
});

describe('reliabilityOf', () => {
  const factorOf = (
    factor: ReliabilityFactor,
    ...args: Parameters<typeof reliabilityOf>
  ) => {
    const found = reliabilityOf(...args)!.factors.find(
      (item) => item.factor === factor,
    )!;
    return [found.value, found.penalty];
  };

  it('is null without public transport', () => {
    expect(
      reliabilityOf(ROUTES_EXAMPLE.routes[0].stretches, noHistory, []),
    ).toBeNull();
    expect(
      reliabilityOf(ROUTES_EXAMPLE.routes[2].stretches, noHistory, []),
    ).toBeNull();
  });

  it('is the best for a direct line that is always on time', () => {
    expect(
      reliabilityOf([CALM[0], L4], () => delays(0, 60, 300, -120), []),
    ).toEqual({
      score: 100,
      level: ReliabilityLevel.HIGH,
      factors: [
        { factor: ReliabilityFactor.PUNCTUALITY, value: 100, penalty: 0 },
        { factor: ReliabilityFactor.TRANSFERS, value: 0, penalty: 0 },
        { factor: ReliabilityFactor.TRANSFER_MARGIN, value: null, penalty: 0 },
        { factor: ReliabilityFactor.INCIDENTS, value: 0, penalty: 0 },
      ],
    });
  });

  it('takes the line with the worst punctuality', () => {
    const history = (stretch: TransitStretchResponseDto) =>
      stretch.lineShortName === 'L4' ? delays(0, 0) : delays(0, 301, 0, -121);
    expect(factorOf(ReliabilityFactor.PUNCTUALITY, CALM, history, [])).toEqual([
      50, 20,
    ]);
    expect(
      factorOf(ReliabilityFactor.PUNCTUALITY, CALM, noHistory, []),
    ).toEqual([null, 0]);
  });

  it('counts the transfers, up to a limit', () => {
    expect(factorOf(ReliabilityFactor.TRANSFERS, CALM, noHistory, [])).toEqual([
      1, 5,
    ]);
    expect(
      factorOf(
        ReliabilityFactor.TRANSFERS,
        [L4, L4, L4, L4, L4],
        noHistory,
        [],
      ),
    ).toEqual([4, 15]);
  });

  describe('margin of the transfers', () => {
    const marginOf = (stretches: StretchResponseDto[], history = noHistory) =>
      factorOf(ReliabilityFactor.TRANSFER_MARGIN, stretches, history, []);

    it('is what is left after walking', () => {
      // 07:44:30 + 3 min on foot, and the metro leaves at 07:50:00
      expect(marginOf(CALM)).toEqual([150, 5]);
    });

    it('costs twice when it is not a metro', () => {
      expect(marginOf(change(3, { transitMode: TRoute.BUS }, CALM))).toEqual([
        150, 10,
      ]);
    });

    it('is shorter when the previous line is usually late and not live', () => {
      const late = () => delays(120, 120) as never;
      const toBus = change(3, { transitMode: TRoute.BUS }, CALM);
      expect(marginOf(toBus, late)).toEqual([150, 10]);
      expect(marginOf(change(1, { realtime: false }, toBus), late)).toEqual([
        30, 20,
      ]);
      const veryLate = () => delays(900, 900) as never;
      expect(marginOf(change(1, { realtime: false }, toBus), veryLate)).toEqual(
        [0, 20],
      );
    });

    it('does not matter with 5 minutes or more', () => {
      const later = change(3, { startTime: '2026-11-12T07:52:30Z' }, CALM);
      expect(marginOf(later)).toEqual([300, 0]);
    });
  });

  describe('incidents', () => {
    const incidentsOf = (
      stretches: StretchResponseDto[],
      ...incidents: RouteIncident[]
    ) => factorOf(ReliabilityFactor.INCIDENTS, stretches, noHistory, incidents);

    it('counts an alert once and not the ones that do no harm', () => {
      // A strike on both lines and a broken lift
      expect(incidentsOf(EXAMPLE)).toEqual([1, 20]);
    });

    it.each<[string, Partial<AlertResponseDto>, number[]]>([
      ['a detour of the line', { effect: AlertEffect.DETOUR }, [1, 10]],
      ['an unknown effect', { effect: AlertEffect.OTHER_EFFECT }, [1, 5]],
      [
        'a detour at a stop of the route',
        {
          effect: AlertEffect.DETOUR,
          stopIds: [L4.intermediateStops[0].stopId!],
        },
        [1, 10],
      ],
      [
        'a detour at other stops of the line',
        { effect: AlertEffect.DETOUR, stopIds: ['other'] },
        [0, 0],
      ],
      ['a line without service', { effect: AlertEffect.NO_SERVICE }, [1, 20]],
    ])('weighs %s', (_name, changes, expected) => {
      const alert: AlertResponseDto = Object.assign(
        {},
        (EXAMPLE[1] as TransitStretchResponseDto).alerts[0],
        changes,
      );
      expect(incidentsOf(change(1, { alerts: [alert] }, CALM))).toEqual(
        expected,
      );
    });

    it('trusts more the official and confirmed ones', () => {
      expect(incidentsOf(CALM, incident())).toEqual([1, 5]);
      for (const changes of [
        { validation: TIncidentValidation.CONFIRMED },
        { source: TDataSource.OFFICIAL },
      ]) {
        expect(incidentsOf(CALM, incident(changes))).toEqual([1, 15]);
      }
    });

    it.each<[string, Partial<RouteIncident>]>([
      ['of another line', { routeId: 'other' }],
      ['dismissed', { validation: TIncidentValidation.DISMISSED }],
      ['that has ended', { endsAt: new Date('2026-11-12T07:30:00Z') }],
      ['that has not started', { startsAt: new Date('2026-11-12T09:00:00Z') }],
      ['at a stop of the line out of the route', { locationId: 'other' }],
      [
        'at a stop the vehicle only passes through',
        { routeId: null, locationId: L4.intermediateStops[0].stopId },
      ],
    ])('leaves out one %s', (_name, changes) => {
      expect(incidentsOf(CALM, incident(changes))).toEqual([0, 0]);
    });

    it('includes one at a stop of the route', () => {
      expect(
        incidentsOf(
          CALM,
          incident({ routeId: null, locationId: L4.from.stopId }),
          incident({
            incidentId: 'i2',
            locationId: L4.intermediateStops[0].stopId,
          }),
        ),
      ).toEqual([2, 10]);
    });
  });

  it('goes down to LOW, and never below 0', () => {
    const never = () => delays(900, 900);
    const medium = reliabilityOf([L4], () => delays(900, 0), [
      incident({ source: TDataSource.OFFICIAL }),
    ])!;
    expect([medium.score, medium.level]).toEqual([65, ReliabilityLevel.MEDIUM]);

    const many = Array.from({ length: 9 }, (_, i) =>
      incident({ incidentId: `${i}`, source: TDataSource.OFFICIAL }),
    );
    const bus = Object.assign({}, L4, {
      realtime: false,
      transitMode: TRoute.BUS,
    });
    const low = reliabilityOf([bus, bus, bus, bus], never, many)!;
    expect([low.score, low.level]).toEqual([0, ReliabilityLevel.LOW]);
  });
});
