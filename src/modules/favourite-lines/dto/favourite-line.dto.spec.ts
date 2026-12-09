import { validateQuery } from '../../../common/validation/validate-query.testing';
import { CreateFavouriteLineDto } from './create-favourite-line.dto';
import { UpdateFavouriteLineDto } from './update-favourite-line.dto';

// validateQuery runs the global ValidationPipe; a JSON body goes through the
// same pipe, with numbers already parsed
const validate = <T>(dto: new () => T, body: Record<string, unknown>) =>
  validateQuery(dto, body as Record<string, string>);

const LINE = 'a1b2c3d4-0000-4000-8000-000000000001';

describe('CreateFavouriteLineDto', () => {
  const body = { routeId: LINE, name: 'Al cole', color: 0x7a88bfff };

  it('accepts a valid body', async () => {
    const { value, errors } = await validate(CreateFavouriteLineDto, body);

    expect(errors).toBeUndefined();
    expect(value).toEqual(body);
  });

  it('accepts a body with only the line', async () => {
    const { value, errors } = await validate(CreateFavouriteLineDto, {
      routeId: LINE,
    });

    expect(errors).toBeUndefined();
    expect(value).toEqual({ routeId: LINE });
  });

  it.each([['name'], ['color']])('rejects a null %s', async (field) => {
    const { errors } = await validate(CreateFavouriteLineDto, {
      ...body,
      [field]: null,
    });

    expect(errors).toBeDefined();
  });

  it('cleans the name', async () => {
    const { value } = await validate(CreateFavouriteLineDto, {
      ...body,
      name: '  Al \n cole ',
    });

    expect(value?.name).toBe('Al cole');
  });

  it('lowercases the line id', async () => {
    const { value, errors } = await validate(CreateFavouriteLineDto, {
      ...body,
      routeId: LINE.toUpperCase(),
    });

    expect(errors).toBeUndefined();
    expect(value?.routeId).toBe(LINE);
  });

  it('rejects a missing or malformed line id', async () => {
    expect(
      (await validate(CreateFavouriteLineDto, { ...body, routeId: undefined }))
        .errors,
    ).toBeDefined();
    expect(
      (await validate(CreateFavouriteLineDto, { ...body, routeId: '42' }))
        .errors,
    ).toEqual(['routeId must be a UUID']);
  });

  it.each([[''], ['   '], ['x'.repeat(51)], [42]])(
    'rejects the name %p',
    async (name) => {
      const { errors } = await validate(CreateFavouriteLineDto, {
        ...body,
        name,
      });

      expect(errors).toBeDefined();
    },
  );

  it.each([[-1], [0x100000000], [1.5], ['#ff0000ff']])(
    'rejects the color %p',
    async (color) => {
      const { errors } = await validate(CreateFavouriteLineDto, {
        ...body,
        color,
      });

      expect(errors).toBeDefined();
    },
  );

  it('accepts the whole color range', async () => {
    for (const color of [0, 0xffffffff]) {
      const { errors } = await validate(CreateFavouriteLineDto, {
        ...body,
        color,
      });
      expect(errors).toBeUndefined();
    }
  });

  it('drops unknown fields', async () => {
    const { value } = await validate(CreateFavouriteLineDto, {
      ...body,
      userId: 'someone-else',
    });

    expect(value).not.toHaveProperty('userId');
  });
});

describe('UpdateFavouriteLineDto', () => {
  it('accepts only a name, only a color or nothing', async () => {
    for (const body of [{ name: 'Feina' }, { color: 0 }, {}]) {
      expect(
        (await validate(UpdateFavouriteLineDto, body)).errors,
      ).toBeUndefined();
    }
  });

  it('still validates the fields sent', async () => {
    expect(
      (await validate(UpdateFavouriteLineDto, { name: '' })).errors,
    ).toBeDefined();
    expect(
      (await validate(UpdateFavouriteLineDto, { color: -1 })).errors,
    ).toBeDefined();
  });

  it.each([['name'], ['color']])('rejects a null %s', async (field) => {
    const { errors } = await validate(UpdateFavouriteLineDto, {
      [field]: null,
    });

    expect(errors).toBeDefined();
  });

  it('does not let the line change', async () => {
    const { value } = await validate(UpdateFavouriteLineDto, {
      routeId: 'a1b2c3d4-0000-4000-8000-000000000002',
    });

    expect(value).not.toHaveProperty('routeId');
  });
});
