import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { TimePreference } from '../../../database/enums';
import { validateQuery } from '../../../common/validation/validate-query.testing';
import { AllowedTransitMode } from '../enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../enums/routing-preference.enum';
import { StretchMode } from '../enums/stretch-mode.enum';
import { RoutesQueryDto } from './routes-query.dto';

const VALID = { from: '41.3851,2.1734', to: '41.4036,2.1744' };

async function errorsOf(plain: Record<string, unknown>): Promise<string[]> {
  const dto = plainToInstance(RoutesQueryDto, plain);
  const errors = await validate(dto, { whitelist: true });
  return errors.map((error) => error.property);
}

describe('RoutesQueryDto', () => {
  it('applies the defaults', async () => {
    const dto = plainToInstance(RoutesQueryDto, VALID);

    expect(await validate(dto)).toHaveLength(0);
    expect(dto.from).toEqual({ lat: 41.3851, lon: 2.1734 });
    expect(dto.to).toEqual({ lat: 41.4036, lon: 2.1744 });
    expect(dto.timePreference).toBe(TimePreference.DEPART_AT);
    expect(dto.modes).toEqual([StretchMode.WALK, StretchMode.PUBLIC_TRANSPORT]);
    expect(dto.limit).toBe(3);
    expect(dto.routingPreference).toBe(RoutingPreference.FASTEST);
    expect(dto.transitModes).toBeUndefined();
    expect(dto.wheelchair).toBe(false);
  });

  it('requires from and to', async () => {
    expect(await errorsOf({})).toEqual(expect.arrayContaining(['from', 'to']));
  });

  it.each(['41.3851', '41.3851,', 'a,b', '91,0', '0,181', '1,2,3'])(
    'rejects the point %p',
    async (from) => {
      expect(await errorsOf({ ...VALID, from })).toEqual(['from']);
    },
  );

  it('accepts negative coordinates and spaces around the comma', async () => {
    expect(await errorsOf({ ...VALID, from: '-33.86 , -70.5' })).toEqual([]);
  });

  it('parses modes as a comma list or as repeated values', async () => {
    const list = plainToInstance(RoutesQueryDto, {
      ...VALID,
      modes: 'WALK,BIKE',
    });
    const repeated = plainToInstance(RoutesQueryDto, {
      ...VALID,
      modes: ['WALK', 'BIKE'],
    });

    expect(list.modes).toEqual(['WALK', 'BIKE']);
    expect(repeated.modes).toEqual(['WALK', 'BIKE']);
    expect(await validate(list)).toHaveLength(0);
  });

  it.each(['', ',', 'WALK,WALK', 'WALK,PLANE'])(
    'rejects modes %p',
    async (modes) => {
      expect(await errorsOf({ ...VALID, modes })).toEqual(['modes']);
    },
  );

  it('requires a UTC offset in time', async () => {
    expect(await errorsOf({ ...VALID, time: '2026-11-12T08:30:00' })).toEqual([
      'time',
    ]);
    expect(
      await errorsOf({ ...VALID, time: '2026-11-12T08:30:00+01:00' }),
    ).toEqual([]);
    expect(await errorsOf({ ...VALID, time: '2026-11-12T08:30:00Z' })).toEqual(
      [],
    );
  });

  it('validates targetArrival like time', async () => {
    expect(
      await errorsOf({ ...VALID, targetArrival: '2026-11-12T09:00:00+01:00' }),
    ).toEqual([]);
    for (const targetArrival of ['2026-11-12T09:00:00', '09:00', '']) {
      expect(await errorsOf({ ...VALID, targetArrival })).toEqual([
        'targetArrival',
      ]);
    }
  });

  it('validates timePreference', async () => {
    expect(await errorsOf({ ...VALID, timePreference: 'ARRIVE_BY' })).toEqual(
      [],
    );
    expect(await errorsOf({ ...VALID, timePreference: 'NOW' })).toEqual([
      'timePreference',
    ]);
  });

  it.each([
    ['limit', '0'],
    ['limit', '6'],
    ['limit', '1.5'],
  ])('rejects %s=%s', async (name, value) => {
    expect(await errorsOf({ ...VALID, [name]: value })).toEqual([name]);
  });

  it('parses limit', async () => {
    const dto = plainToInstance(RoutesQueryDto, { ...VALID, limit: '5' });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto.limit).toBe(5);
  });

  it('accepts every mode, BIKE_SHARE included', async () => {
    const modes = Object.values(StretchMode).join(',');
    expect(await errorsOf({ ...VALID, modes })).toEqual([]);
  });

  it('keeps the preferences the app sends through the global pipe', async () => {
    const { value } = await validateQuery(RoutesQueryDto, {
      ...VALID,
      routingPreference: 'FEWEST_TRANSFERS',
      transitModes: 'SUBWAY,RAIL',
      wheelchair: 'true',
    });

    expect(value).toMatchObject({
      routingPreference: RoutingPreference.FEWEST_TRANSFERS,
      transitModes: [AllowedTransitMode.SUBWAY, AllowedTransitMode.RAIL],
      wheelchair: true,
    });
  });

  it.each(['FASTEST', 'FEWEST_TRANSFERS', 'LESS_WALKING'])(
    'accepts routingPreference %p',
    async (routingPreference) => {
      expect(await errorsOf({ ...VALID, routingPreference })).toEqual([]);
    },
  );

  it.each(['', 'CHEAPEST', 'fastest'])(
    'rejects routingPreference %p',
    async (routingPreference) => {
      expect(await errorsOf({ ...VALID, routingPreference })).toEqual([
        'routingPreference',
      ]);
    },
  );

  it('parses transitModes as a comma list or as repeated values', async () => {
    const all = 'SUBWAY,BUS,RAIL,TRAM,FUNICULAR,FERRY';
    const list = plainToInstance(RoutesQueryDto, {
      ...VALID,
      transitModes: all,
    });
    const repeated = plainToInstance(RoutesQueryDto, {
      ...VALID,
      transitModes: ['BUS', 'TRAM'],
    });

    expect(await validate(list)).toHaveLength(0);
    expect(list.transitModes).toEqual(all.split(','));
    expect(repeated.transitModes).toEqual(['BUS', 'TRAM']);
  });

  it.each(['', ',', 'BUS,BUS', 'BUS,WALK', 'TROLLEYBUS'])(
    'rejects transitModes %p',
    async (transitModes) => {
      expect(await errorsOf({ ...VALID, transitModes })).toEqual([
        'transitModes',
      ]);
    },
  );

  it.each([
    ['true', true],
    ['false', false],
  ])('reads wheelchair=%s as %p', async (wheelchair, expected) => {
    const { value } = await validateQuery(RoutesQueryDto, {
      ...VALID,
      wheelchair,
    });
    expect(value?.wheelchair).toBe(expected);
  });

  it.each(['', '1', 'yes', 'TRUE'])(
    'rejects wheelchair %p',
    async (wheelchair) => {
      expect(await errorsOf({ ...VALID, wheelchair })).toEqual(['wheelchair']);
    },
  );
});
