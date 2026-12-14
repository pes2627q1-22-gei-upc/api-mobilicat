import { CongestionLevel } from '../enums/congestion-level.enum';
import {
  cacheKeyOf,
  chunk,
  levelOf,
  normalizeResult,
  parseEstimateResponse,
  roundTimeframe,
  toEstimateRequest,
  worstLevel,
} from './congestion.helper';

const { LOW, MEDIUM, HIGH } = CongestionLevel;

describe('levelOf', () => {
  it('follows the thresholds of AProp!', () => {
    expect(levelOf(0.1)).toBe(LOW);
    expect(levelOf(0.39)).toBe(LOW);
    expect(levelOf(0.4)).toBe(MEDIUM);
    expect(levelOf(0.69)).toBe(MEDIUM);
    expect(levelOf(0.7)).toBe(HIGH);
    expect(levelOf(1)).toBe(HIGH);
  });
});

describe('worstLevel', () => {
  it('picks the most crowded level', () => {
    expect(worstLevel([LOW, HIGH, MEDIUM])).toBe(HIGH);
    expect(worstLevel([LOW, MEDIUM])).toBe(MEDIUM);
    expect(worstLevel([])).toBeNull();
  });
});

describe('normalizeResult', () => {
  const raw = {
    id: 'it0_board_0',
    latitude: 41.3871,
    longitude: 2.1701,
    congestion_factor: 0.85,
    level: 'HIGH',
    events_count: 4,
  };

  it('maps the snake_case result', () => {
    expect(normalizeResult(raw)).toEqual({
      id: 'it0_board_0',
      estimate: { factor: 0.85, level: HIGH, eventsCount: 4 },
    });
  });

  it('clamps the factor to 0.1-1.0 and rounds it to 2 decimals', () => {
    const of = (congestion_factor: number) =>
      normalizeResult({ ...raw, level: undefined, congestion_factor })
        ?.estimate;
    expect(of(1.7)).toMatchObject({ factor: 1, level: HIGH });
    expect(of(-3)).toMatchObject({ factor: 0.1, level: LOW });
    expect(of(0.456)).toMatchObject({ factor: 0.46, level: MEDIUM });
  });

  it('derives the level when it is missing or unknown', () => {
    expect(
      normalizeResult({ ...raw, level: undefined, congestion_factor: 0.5 })
        ?.estimate.level,
    ).toBe(MEDIUM);
    expect(
      normalizeResult({ ...raw, level: 'EXTREME', congestion_factor: 0.2 })
        ?.estimate.level,
    ).toBe(LOW);
  });

  it('counts 0 events when events_count is broken', () => {
    expect(
      normalizeResult({ ...raw, events_count: -1 })?.estimate.eventsCount,
    ).toBe(0);
    expect(
      normalizeResult({ ...raw, events_count: 'x' })?.estimate.eventsCount,
    ).toBe(0);
  });

  it('rejects a result without id or factor', () => {
    expect(normalizeResult({ ...raw, id: 3 })).toBeNull();
    expect(normalizeResult({ ...raw, congestion_factor: 'high' })).toBeNull();
    expect(normalizeResult({ ...raw, congestion_factor: NaN })).toBeNull();
    expect(normalizeResult(null)).toBeNull();
  });
});

describe('parseEstimateResponse', () => {
  it('maps the results by id and skips broken ones', () => {
    const estimates = parseEstimateResponse({
      results: [
        { id: 'a', congestion_factor: 0.2, level: 'LOW', events_count: 0 },
        { id: 'b' },
      ],
    });
    expect([...estimates.keys()]).toEqual(['a']);
  });

  it('throws when there is no results array', () => {
    expect(() => parseEstimateResponse({ error: 'x' })).toThrow();
    expect(() => parseEstimateResponse('ok')).toThrow();
  });
});

describe('roundTimeframe', () => {
  it('widens the timeframe to 15 minute slots', () => {
    expect(
      roundTimeframe({
        start: new Date('2026-12-11T18:07:30Z'),
        end: new Date('2026-12-11T18:31:00Z'),
      }),
    ).toEqual({
      start: new Date('2026-12-11T18:00:00Z'),
      end: new Date('2026-12-11T18:45:00Z'),
    });
  });

  it('keeps times already on a slot', () => {
    const start = new Date('2026-12-11T18:15:00Z');
    expect(roundTimeframe({ start, end: start })).toEqual({
      start,
      end: start,
    });
  });
});

describe('cacheKeyOf', () => {
  const timeframe = {
    start: new Date('2026-12-11T18:00:00Z'),
    end: new Date('2026-12-11T18:30:00Z'),
  };

  it('is the same for places a few meters apart', () => {
    expect(
      cacheKeyOf(
        { id: 'a', latitude: 41.38711, longitude: 2.17012 },
        timeframe,
      ),
    ).toBe(
      cacheKeyOf(
        { id: 'b', latitude: 41.38708, longitude: 2.17009 },
        timeframe,
      ),
    );
  });

  it('changes with the radius and the timeframe', () => {
    const place = { id: 'a', latitude: 41.3871, longitude: 2.1701 };
    const key = cacheKeyOf(place, timeframe);
    expect(cacheKeyOf({ ...place, radiusKm: 2 }, timeframe)).not.toBe(key);
    expect(
      cacheKeyOf(place, {
        ...timeframe,
        end: new Date('2026-12-11T18:45:00Z'),
      }),
    ).not.toBe(key);
  });
});

describe('toEstimateRequest', () => {
  it('writes snake_case with a radius of 1 km by default', () => {
    expect(
      toEstimateRequest(
        [
          { id: 'a', latitude: 41.3871, longitude: 2.1701 },
          { id: 'b', latitude: 41.4, longitude: 2.17, radiusKm: 2.5 },
        ],
        {
          start: new Date('2026-12-11T18:00:00Z'),
          end: new Date('2026-12-11T18:30:00Z'),
        },
      ),
    ).toEqual({
      timeframe: {
        start_time: '2026-12-11T18:00:00.000Z',
        end_time: '2026-12-11T18:30:00.000Z',
      },
      locations: [
        { id: 'a', latitude: 41.3871, longitude: 2.1701, radius_km: 1 },
        { id: 'b', latitude: 41.4, longitude: 2.17, radius_km: 2.5 },
      ],
    });
  });
});

describe('chunk', () => {
  it('splits in pieces of at most the size', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 100)).toEqual([]);
  });
});
