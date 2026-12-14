import { validateQuery } from '../../../common/validation/validate-query.testing';
import { AllowedTransitMode } from '../../routes/enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../../routes/enums/routing-preference.enum';
import { Language } from '../enums/language.enum';
import { UpdatePreferencesDto } from './update-preferences.dto';

const validate = (body: Record<string, unknown>) =>
  validateQuery(UpdatePreferencesDto, body as Record<string, string>);

describe('UpdatePreferencesDto', () => {
  const body = {
    language: Language.ES,
    vibrateOnArrival: true,
    notifyIncidents: false,
    notifyDeparture: false,
    departureNotice: 15,
    recommendationsEnabled: false,
    walkingSpeed: 1.2,
    bikingSpeed: 5,
    routingPreference: RoutingPreference.LESS_WALKING,
    transitModes: [AllowedTransitMode.BUS, AllowedTransitMode.TRAM],
    wheelchair: true,
    useOwnBike: false,
    useBikeShare: true,
  };

  it('accepts a full body', async () => {
    const { value, errors } = await validate(body);

    expect(errors).toBeUndefined();
    expect(value).toEqual(body);
  });

  it('accepts a single field', async () => {
    const { value, errors } = await validate({ language: Language.EN });

    expect(errors).toBeUndefined();
    expect(value).toEqual({ language: Language.EN });
  });

  it('accepts an empty body (the service rejects it)', async () => {
    const { value, errors } = await validate({});

    expect(errors).toBeUndefined();
    expect(value).toEqual({});
  });

  it('drops unknown fields', async () => {
    const { value } = await validate({
      language: Language.CA,
      isPremium: true,
    });

    expect(value).toEqual({ language: Language.CA });
  });

  it.each([['fr'], ['CA'], [''], [1]])(
    'rejects the language %p',
    async (language) => {
      expect((await validate({ language })).errors).toBeDefined();
    },
  );

  it.each([
    ['vibrateOnArrival'],
    ['notifyIncidents'],
    ['notifyDeparture'],
    ['recommendationsEnabled'],
    ['wheelchair'],
    ['useOwnBike'],
    ['useBikeShare'],
  ])('rejects a %s that is not a boolean', async (field) => {
    expect((await validate({ [field]: 'true' })).errors).toBeDefined();
    expect((await validate({ [field]: 1 })).errors).toBeDefined();
  });

  it.each([[0], [120]])('accepts the departure notice %p', async (minutes) => {
    expect(
      (await validate({ departureNotice: minutes })).errors,
    ).toBeUndefined();
  });

  it.each([[-1], [121], [2.5], ['10']])(
    'rejects the departure notice %p',
    async (minutes) => {
      expect(
        (await validate({ departureNotice: minutes })).errors,
      ).toBeDefined();
    },
  );

  it.each([[0], [-1.4], [5.1], ['1.4']])(
    'rejects the walking speed %p',
    async (speed) => {
      expect((await validate({ walkingSpeed: speed })).errors).toBeDefined();
    },
  );

  it.each([['CHEAPEST'], ['fastest'], [''], [1]])(
    'rejects the routing preference %p',
    async (routingPreference) => {
      expect((await validate({ routingPreference })).errors).toBeDefined();
    },
  );

  it.each([
    ['an empty list', []],
    ['a repeated value', ['BUS', 'BUS']],
    ['an unknown value', ['BUS', 'WALK']],
    ['a value that is not a list', 'BUS'],
  ])('rejects the transit modes with %s', async (_, transitModes) => {
    expect((await validate({ transitModes })).errors).toBeDefined();
  });

  it.each([
    ['routingPreference'],
    ['transitModes'],
    ['wheelchair'],
    ['useOwnBike'],
    ['useBikeShare'],
  ])('rejects a null %s', async (field) => {
    expect((await validate({ [field]: null })).errors).toBeDefined();
  });

  it.each([[0], [-4.5], [15.1], ['4.5']])(
    'rejects the biking speed %p',
    async (speed) => {
      expect((await validate({ bikingSpeed: speed })).errors).toBeDefined();
    },
  );
});
