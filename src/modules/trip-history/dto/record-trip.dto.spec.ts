import { validateQuery } from '../../../common/validation/validate-query.testing';
import { RecordTripDto } from './record-trip.dto';

const validate = (body: object) =>
  validateQuery(RecordTripDto, body as Record<string, string>);

describe('RecordTripDto', () => {
  const body = {
    kind: 'STARTED',
    origin: { name: 'Casa', lat: 41.387, lon: 2.17 },
    destination: { name: 'Feina', type: 'work', lat: 41.4, lon: 2.19 },
    timeMode: 'ARRIVE_BY',
    time: '2026-12-14T08:30:00+01:00',
  };

  it('accepts a full body', async () => {
    const { value, errors } = await validate(body);

    expect(errors).toBeUndefined();
    expect(value).toEqual(body);
  });

  it('accepts a destination without a type', async () => {
    const destination = { name: 'Platja', lat: 41.4, lon: 2.19 };
    expect((await validate({ ...body, destination })).errors).toBeUndefined();
  });

  it.each([
    ['an unknown kind', { kind: 'PLANNED' }],
    ['no origin', { origin: undefined }],
    ['an origin without a name', { origin: { ...body.origin, name: ' ' } }],
    ['a point out of range', { origin: { ...body.origin, lat: 91 } }],
    ['a point as text', { origin: { ...body.origin, lat: '41.3' } }],
    [
      'an unknown type',
      { destination: { ...body.destination, type: 'office' } },
    ],
    ['an unknown time mode', { timeMode: 'NOW' }],
    ['a time without a zone', { time: '2026-12-14T08:30:00' }],
  ])('rejects %s', async (_, change) => {
    expect((await validate({ ...body, ...change })).errors).toBeDefined();
  });
});
