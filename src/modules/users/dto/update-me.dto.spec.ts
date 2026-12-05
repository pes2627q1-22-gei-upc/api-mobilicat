import { validateQuery } from '../../../common/validation/validate-query.testing';
import { UpdateMeDto } from './update-me.dto';

// validateQuery runs the global ValidationPipe; a JSON body goes through the
// same pipe, with numbers already parsed
const validate = (body: Record<string, unknown>) =>
  validateQuery(UpdateMeDto, body as Record<string, string>);

describe('UpdateMeDto', () => {
  const body = {
    nickname: 'marta.vila',
    email: 'marta@example.com',
    preferredName: 'Marta',
    walkingSpeed: 1.2,
    bikingSpeed: 5,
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

  it.each(Object.keys(body))('rejects a null %s', async (field) => {
    const { errors } = await validate({ [field]: null });

    expect(errors).toBeDefined();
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
    ['a zero walking speed', { walkingSpeed: 0 }],
    ['a negative biking speed', { bikingSpeed: -1 }],
    ['a walking speed too high', { walkingSpeed: 5.1 }],
    ['a biking speed too high', { bikingSpeed: 15.1 }],
    ['a speed that is not a number', { walkingSpeed: '1.4' }],
  ])('rejects %s', async (_, invalid) => {
    const { errors } = await validate(invalid);

    expect(errors).toBeDefined();
  });

  it('drops the fields a user cannot change', async () => {
    const { value, errors } = await validate({
      preferredName: 'Marta',
      isPremium: true,
      userId: '6f1c2e3d-0000-4000-8000-000000000002',
    });

    expect(errors).toBeUndefined();
    expect(value).toEqual({ preferredName: 'Marta' });
  });
});
