import { validateQuery } from '../../../common/validation/validate-query.testing';
import { CreateFavouriteLocationDto } from './create-favourite-location.dto';
import { UpdateFavouriteLocationDto } from './update-favourite-location.dto';

// validateQuery runs the global ValidationPipe; a JSON body goes through the
// same pipe, with numbers already parsed
const validate = <T>(dto: new () => T, body: Record<string, unknown>) =>
  validateQuery(dto, body as Record<string, string>);

describe('CreateFavouriteLocationDto', () => {
  const body = { name: 'Casa', color: 0x7a88bfff, lat: 41.3851, lon: 2.1734 };

  it('accepts a valid body', async () => {
    const { value, errors } = await validate(CreateFavouriteLocationDto, body);

    expect(errors).toBeUndefined();
    expect(value).toEqual(body);
  });

  it('cleans the name', async () => {
    const { value } = await validate(CreateFavouriteLocationDto, {
      ...body,
      name: '  Casa \n de  la iaia ',
    });

    expect(value?.name).toBe('Casa de la iaia');
  });

  it.each([[''], ['   '], ['x'.repeat(51)], [42], [null]])(
    'rejects the name %p',
    async (name) => {
      const { errors } = await validate(CreateFavouriteLocationDto, {
        ...body,
        name,
      });

      expect(errors).toBeDefined();
    },
  );

  it.each([[-1], [0x100000000], [1.5], ['#ff0000ff'], [null]])(
    'rejects the color %p',
    async (color) => {
      const { errors } = await validate(CreateFavouriteLocationDto, {
        ...body,
        color,
      });

      expect(errors).toBeDefined();
    },
  );

  it.each([
    ['a missing lat', { lat: undefined }],
    ['a missing lon', { lon: undefined }],
    ['a lat as a string', { lat: '41.3851' }],
    ['a lon as a string', { lon: '2.1734' }],
    ['a null lat', { lat: null }],
    ['a lat out of range', { lat: 91 }],
    ['a lon out of range', { lon: 181 }],
  ])('rejects %s', async (_, point) => {
    const { errors } = await validate(CreateFavouriteLocationDto, {
      ...body,
      ...point,
    });

    expect(errors).toBeDefined();
  });

  it('rejects a point outside the service area', async () => {
    // Madrid
    const { errors } = await validate(CreateFavouriteLocationDto, {
      ...body,
      lat: 40.4168,
      lon: -3.7038,
    });

    expect(errors).toEqual([
      'lat and lon must be inside the service area (Catalonia)',
    ]);
  });

  it('drops unknown fields', async () => {
    const { value } = await validate(CreateFavouriteLocationDto, {
      ...body,
      userId: 'someone-else',
      locationId: 'a1b2c3d4-0000-4000-8000-000000000001',
    });

    expect(value).not.toHaveProperty('userId');
    expect(value).not.toHaveProperty('locationId');
  });
});

describe('UpdateFavouriteLocationDto', () => {
  it.each([
    [{}],
    [{ name: 'Feina' }],
    [{ color: 0 }],
    [{ lat: 41.4, lon: 2.15 }],
    [{ name: 'Feina', color: 0xffffffff, lat: 41.4, lon: 2.15 }],
  ])('accepts %p', async (body) => {
    const { value, errors } = await validate(UpdateFavouriteLocationDto, body);

    expect(errors).toBeUndefined();
    expect(value).toEqual(body);
  });

  it.each([
    [{ name: '' }],
    [{ name: null }],
    [{ color: -1 }],
    [{ color: null }],
    [{ lat: 41.4 }],
    [{ lon: 2.15 }],
    [{ lat: null, lon: null }],
    [{ lat: 40.4168, lon: -3.7038 }],
  ])('rejects %p', async (body) => {
    const { errors } = await validate(UpdateFavouriteLocationDto, body);

    expect(errors).toBeDefined();
  });
});
