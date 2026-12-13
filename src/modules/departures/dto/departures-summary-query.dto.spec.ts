import { validateQuery } from '../../../common/validation/validate-query.testing';
import {
  DEFAULT_DEPARTURES_PER_LINE,
  DEFAULT_NEARBY_STOPS,
  DeparturesSummaryQueryDto,
} from './departures-summary-query.dto';

const A = 'a1b2c3d4-0000-4000-8000-000000000001';
const B = 'a1b2c3d4-0000-4000-8000-000000000002';

describe('DeparturesSummaryQueryDto', () => {
  it('fills in the defaults', async () => {
    const { value, errors } = await validateQuery(DeparturesSummaryQueryDto, {
      lat: '41.3851',
      lon: '2.1734',
    });
    expect(errors).toBeUndefined();
    expect(value).toEqual(
      expect.objectContaining({
        maxStops: DEFAULT_NEARBY_STOPS,
        departuresPerLine: DEFAULT_DEPARTURES_PER_LINE,
      }),
    );
  });

  it('splits comma separated stops', async () => {
    const { value, errors } = await validateQuery(DeparturesSummaryQueryDto, {
      stops: `${A}, ${B}`,
    });
    expect(errors).toBeUndefined();
    expect(value?.stops).toEqual([A, B]);
  });

  it('accepts repeated stops parameters', async () => {
    const { value } = await validateQuery(DeparturesSummaryQueryDto, {
      stops: [A, B] as unknown as string,
    });
    expect(value?.stops).toEqual([A, B]);
  });

  it('rejects a stop that is not a UUID', async () => {
    const { errors } = await validateQuery(DeparturesSummaryQueryDto, {
      stops: `${A},abc`,
    });
    expect(errors).toEqual(['each value in stops must be a UUID']);
  });

  it('rejects more than 10 stops', async () => {
    const { errors } = await validateQuery(DeparturesSummaryQueryDto, {
      stops: Array(11).fill(A).join(','),
    });
    expect(errors).toEqual(['stops must contain no more than 10 elements']);
  });

  it('rejects more than 5 departures per line', async () => {
    const { errors } = await validateQuery(DeparturesSummaryQueryDto, {
      stops: A,
      departuresPerLine: '6',
    });
    expect(errors).toEqual(['departuresPerLine must not be greater than 5']);
  });
});
