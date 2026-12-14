import { TRoute } from '../../../database/enums';
import { DelayBasis } from '../../delays/enums/delay-basis.enum';
import { ROUTES_EXAMPLE } from '../docs/routes.example';
import type {
  StretchResponseDto,
  TransitStretchResponseDto,
} from '../dto/stretch-response.dto';
import { ArrivalLevel, TransferRisk } from '../enums/arrival-estimate.enum';
import { arrivalEstimateOf } from './arrival-estimate.helper';

const CAR = ROUTES_EXAMPLE.routes[0].stretches;
const BIKE_SHARE = ROUTES_EXAMPLE.routes[2].stretches;

const change = (
  stretches: StretchResponseDto[],
  index: number,
  changes: Partial<TransitStretchResponseDto>,
): StretchResponseDto[] =>
  stretches.map((stretch, i) =>
    i === index
      ? (Object.assign({}, stretch, changes) as StretchResponseDto)
      : stretch,
  );

const late = (seconds: number): Partial<TransitStretchResponseDto> => ({
  realtime: false,
  expectedDelay: { seconds, sampleSize: 20, basis: DelayBasis.TIME },
});

// Walk, L4 (live, arrives 07:44:30), 3 min walk, L5 (07:50:00 to 07:51:30),
// 2 min walk until 07:53:30. 150 spare seconds at the transfer.
const METRO = change(ROUTES_EXAMPLE.routes[1].stretches, 3, late(0));
/** The same with a bus instead of the L5. */
const BUS = change(METRO, 3, { transitMode: TRoute.BUS });

const at = (time: string) => new Date(`2026-11-12T${time}Z`);
const FAR = at('09:00:00');

describe('arrivalEstimateOf', () => {
  it.each([
    ['07:49:00', ArrivalLevel.ON_TIME, 300],
    ['07:48:59', ArrivalLevel.AT_RISK, 299],
    ['07:44:00', ArrivalLevel.AT_RISK, 0],
    ['07:43:59', ArrivalLevel.LATE, -1],
  ])('compares a car arriving at 07:44 with %s', (target, level, margin) => {
    expect(arrivalEstimateOf(CAR, at(target))).toEqual({
      level,
      estimatedArrival: '2026-11-12T07:44:00Z',
      marginSeconds: margin,
      transferRisk: TransferRisk.NONE,
    });
  });

  it('keeps the waits of a route without public transport', () => {
    expect(arrivalEstimateOf(BIKE_SHARE, FAR).estimatedArrival).toBe(
      ROUTES_EXAMPLE.routes[2].endTime,
    );
  });

  it('adds the usual delay of the last line to the arrival', () => {
    const route = change(METRO, 3, late(240));
    expect(arrivalEstimateOf(route, at('08:00:00'))).toEqual({
      level: ArrivalLevel.AT_RISK,
      estimatedArrival: '2026-11-12T07:57:30Z',
      marginSeconds: 150,
      transferRisk: TransferRisk.NONE,
    });
  });

  it('does not add it to live times, nor counts on being early', () => {
    const live = change(METRO, 3, { ...late(240), realtime: true });
    const early = change(METRO, 3, late(-120));
    const unknown = change(METRO, 3, { realtime: false, expectedDelay: null });
    for (const route of [live, early, unknown]) {
      expect(arrivalEstimateOf(route, FAR).estimatedArrival).toBe(
        '2026-11-12T07:53:30Z',
      );
    }
  });

  it('makes up for the delay of a line at the transfer', () => {
    // 100 seconds late, but the bus leaves at its time
    const route = change(BUS, 1, late(100));
    expect(arrivalEstimateOf(route, FAR).estimatedArrival).toBe(
      '2026-11-12T07:53:30Z',
    );
  });

  it.each([
    [30, TransferRisk.NONE, ArrivalLevel.ON_TIME],
    [31, TransferRisk.TIGHT, ArrivalLevel.AT_RISK],
    [150, TransferRisk.TIGHT, ArrivalLevel.AT_RISK],
    [151, TransferRisk.MISSED, ArrivalLevel.LATE],
  ])(
    'sees the risk of changing to a bus after %i seconds of delay',
    (delay, transferRisk, level) => {
      expect(arrivalEstimateOf(change(BUS, 1, late(delay)), FAR)).toMatchObject(
        { transferRisk, level },
      );
    },
  );

  it.each([
    [150, TransferRisk.NONE, ArrivalLevel.ON_TIME],
    [151, TransferRisk.TIGHT, ArrivalLevel.AT_RISK],
  ])(
    'counts one step less when changing to the metro (%i seconds)',
    (delay, transferRisk, level) => {
      expect(
        arrivalEstimateOf(change(METRO, 1, late(delay)), FAR),
      ).toMatchObject({ transferRisk, level });
    },
  );

  it('keeps the worst transfer', () => {
    const [walk, l4, change1, bus, end] = change(BUS, 1, late(151));
    const tram = Object.assign({}, bus, {
      transitMode: TRoute.TRAM,
      startTime: '2026-11-12T08:10:00Z',
      endTime: '2026-11-12T08:15:00Z',
    });
    expect(
      arrivalEstimateOf([walk, l4, change1, bus, end, tram], FAR).transferRisk,
    ).toBe(TransferRisk.MISSED);
  });
});
