import { validateQuery } from '../../../common/validation/validate-query.testing';
import { isCalendarDate, UpdateMeDto } from './update-me.dto';

// validateQuery runs the global ValidationPipe; a JSON body goes through the
// same pipe, with numbers already parsed
const validate = (body: Record<string, unknown>) =>
  validateQuery(UpdateMeDto, body as Record<string, string>);

describe('UpdateMeDto', () => {
  const body = {
    nickname: 'marta.vila',
    email: 'marta@example.com',
    preferredName: 'Marta',
    bio: 'Vaig en bus a la uni',
    birthDate: '2003-03-12',
  };

  it('accepts a valid body', async () => {
    const { value, errors } = await validate(body);

    expect(errors).toBeUndefined();
    expect(value).toEqual(body);
  });

  it('accepts an empty body', async () => {
    const { value, errors } = await validate({});

    expect(errors).toBeUndefined();
    expect(value).toEqual({});
  });

  it('accepts a body with one field', async () => {
    const { value, errors } = await validate({ preferredName: 'Marta' });

    expect(errors).toBeUndefined();
    expect(value).toEqual({ preferredName: 'Marta' });
  });

  it.each(['nickname', 'email', 'preferredName'])(
    'rejects a null %s',
    async (field) => {
      const { errors } = await validate({ [field]: null });

      expect(errors).toBeDefined();
    },
  );

  it.each(['bio', 'birthDate'])('accepts a null %s', async (field) => {
    const { value, errors } = await validate({ [field]: null });

    expect(errors).toBeUndefined();
    expect(value).toEqual({ [field]: null });
  });

  it('trims the bio and turns a blank one into null', async () => {
    expect((await validate({ bio: '  Hola  ' })).value).toEqual({
      bio: 'Hola',
    });
    expect((await validate({ bio: '   ' })).value).toEqual({ bio: null });
  });

  it('keeps the line breaks of the bio', async () => {
    const { value } = await validate({ bio: 'Hola\nAdéu' });

    expect(value?.bio).toBe('Hola\nAdéu');
  });

  it('accepts a birth date of today and of 1900-01-01', async () => {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Madrid',
    }).format(new Date());

    expect((await validate({ birthDate: today })).errors).toBeUndefined();
    expect(
      (await validate({ birthDate: '1900-01-01' })).errors,
    ).toBeUndefined();
  });

  it('lowercases and trims the email', async () => {
    const { value } = await validate({ email: '  Marta@Example.COM ' });

    expect(value?.email).toBe('marta@example.com');
  });

  it('trims the preferred name', async () => {
    const { value } = await validate({ preferredName: '  Marta ' });

    expect(value?.preferredName).toBe('Marta');
  });

  it.each([
    ['a nickname with an @', { nickname: 'marta@vila' }],
    ['a short nickname', { nickname: 'mv' }],
    ['an invalid email', { email: 'marta' }],
    ['a blank preferred name', { preferredName: '   ' }],
    ['a long preferred name', { preferredName: 'M'.repeat(51) }],
    ['a long bio', { bio: 'a'.repeat(161) }],
    ['a bio that is not text', { bio: 42 }],
    ['a birth date with a time', { birthDate: '2003-03-12T10:00:00Z' }],
    ['a birth date in another format', { birthDate: '12/03/2003' }],
    ['a day that does not exist', { birthDate: '2003-02-29' }],
    ['a birth date before 1900', { birthDate: '1899-12-31' }],
    ['a birth date in the future', { birthDate: '2999-01-01' }],
    ['a birth date that is a number', { birthDate: 20030312 }],
  ])('rejects %s', async (_, invalid) => {
    const { errors } = await validate(invalid);

    expect(errors).toBeDefined();
  });

  it('drops the fields a user cannot change here', async () => {
    const { value, errors } = await validate({
      preferredName: 'Marta',
      isPremium: true,
      userId: '6f1c2e3d-0000-4000-8000-000000000002',
      // Changed with PATCH /me/preferences
      walkingSpeed: 1.2,
      bikingSpeed: 5,
    });

    expect(errors).toBeUndefined();
    expect(value).toEqual({ preferredName: 'Marta' });
  });
});

describe('isCalendarDate', () => {
  it.each(['2003-03-12', '2024-02-29', '1900-01-01'])('accepts %s', (date) => {
    expect(isCalendarDate(date)).toBe(true);
  });

  it.each(['2023-02-29', '2003-13-01', '2003-04-31', '2003-3-12', ''])(
    'rejects %j',
    (date) => {
      expect(isCalendarDate(date)).toBe(false);
    },
  );
});
