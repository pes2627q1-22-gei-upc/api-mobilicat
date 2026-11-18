import { validateQuery } from '../../../common/validation/validate-query.testing';
import { CreateFavouriteStationDto } from './create-favourite-station.dto';
import { UpdateFavouriteStationDto } from './update-favourite-station.dto';

// validateQuery runs the global ValidationPipe; a JSON body goes through the
// same pipe, with numbers already parsed
const validate = <T>(dto: new () => T, body: Record<string, unknown>) =>
  validateQuery(dto, body as Record<string, string>);

const STATION = 'a1b2c3d4-0000-4000-8000-000000000001';

describe('CreateFavouriteStationDto', () => {
  const body = { stationId: STATION, name: 'Casa', color: 0x7a88bfff };

  it('accepts a valid body', async () => {
    const { value, errors } = await validate(CreateFavouriteStationDto, body);

    expect(errors).toBeUndefined();
    expect(value).toEqual(body);
  });

  it('cleans the name', async () => {
    const { value } = await validate(CreateFavouriteStationDto, {
      ...body,
      name: '  Casa \n de  la iaia ',
    });

    expect(value?.name).toBe('Casa de la iaia');
  });

  it('rejects a missing or malformed station id', async () => {
    expect(
      (
        await validate(CreateFavouriteStationDto, {
          ...body,
          stationId: undefined,
        })
      ).errors,
    ).toBeDefined();
    expect(
      (await validate(CreateFavouriteStationDto, { ...body, stationId: '42' }))
        .errors,
    ).toEqual(['stationId must be a UUID']);
  });

  it.each([[''], ['   '], ['x'.repeat(51)], [42]])(
    'rejects the name %p',
    async (name) => {
      const { errors } = await validate(CreateFavouriteStationDto, {
        ...body,
        name,
      });

      expect(errors).toBeDefined();
    },
  );

  it.each([[-1], [0x100000000], [1.5], ['#ff0000ff']])(
    'rejects the color %p',
    async (color) => {
      const { errors } = await validate(CreateFavouriteStationDto, {
        ...body,
        color,
      });

      expect(errors).toBeDefined();
    },
  );

  it('accepts the whole color range', async () => {
    for (const color of [0, 0xffffffff]) {
      const { errors } = await validate(CreateFavouriteStationDto, {
        ...body,
        color,
      });
      expect(errors).toBeUndefined();
    }
  });

  it('drops unknown fields', async () => {
    const { value } = await validate(CreateFavouriteStationDto, {
      ...body,
      userId: 'someone-else',
    });

    expect(value).not.toHaveProperty('userId');
  });
});

describe('UpdateFavouriteStationDto', () => {
  it('accepts only a name or only a color', async () => {
    expect(
      (await validate(UpdateFavouriteStationDto, { name: 'Feina' })).errors,
    ).toBeUndefined();
    expect(
      (await validate(UpdateFavouriteStationDto, { color: 0 })).errors,
    ).toBeUndefined();
  });

  it('still validates the fields sent', async () => {
    expect(
      (await validate(UpdateFavouriteStationDto, { name: '' })).errors,
    ).toBeDefined();
    expect(
      (await validate(UpdateFavouriteStationDto, { color: -1 })).errors,
    ).toBeDefined();
  });

  it('does not let the station change', async () => {
    const { value } = await validate(UpdateFavouriteStationDto, {
      stationId: 'a1b2c3d4-0000-4000-8000-000000000002',
    });

    expect(value).not.toHaveProperty('stationId');
  });
});
