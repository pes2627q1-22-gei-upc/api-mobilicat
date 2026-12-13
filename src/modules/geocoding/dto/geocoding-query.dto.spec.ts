import { validateQuery } from '../../../common/validation/validate-query.testing';
import { GeocodingResultType } from '../enums/geocoding-result-type.enum';
import {
  AUTOCOMPLETE_DEFAULT_LIMIT,
  AutocompleteQueryDto,
  GEOCODING_SEARCH_DEFAULT_LIMIT,
  GeocodingSearchQueryDto,
} from './geocoding-text-query.dto';
import {
  REVERSE_DEFAULT_LIMIT,
  REVERSE_DEFAULT_RADIUS,
  ReverseGeocodingQueryDto,
} from './reverse-geocoding-query.dto';

describe('AutocompleteQueryDto', () => {
  it('takes only a text, with the default limit', async () => {
    const { value } = await validateQuery(AutocompleteQueryDto, {
      q: '  Mallorca\t401 ',
    });
    expect(value).toEqual({
      q: 'Mallorca 401',
      limit: AUTOCOMPLETE_DEFAULT_LIMIT,
    });
  });

  it('converts the focus, the limit and the types', async () => {
    const { value } = await validateQuery(AutocompleteQueryDto, {
      q: 'sants',
      lat: '41.3851',
      lon: '2.1734',
      limit: '10',
      types: 'ADDRESS, PLACE',
    });
    expect(value).toEqual({
      q: 'sants',
      lat: 41.3851,
      lon: 2.1734,
      limit: 10,
      types: [GeocodingResultType.ADDRESS, GeocodingResultType.PLACE],
    });
  });

  it.each([
    [{ q: 'ab' }, 'q must be longer than or equal to 3 characters'],
    [
      { q: 'x'.repeat(101) },
      'q must be shorter than or equal to 100 characters',
    ],
    [{ q: 'sants', limit: '11' }, 'limit must not be greater than 10'],
    [{ q: 'sants', lat: '41.38' }, 'lon must be a longitude string or number'],
    [
      { q: 'sants', lat: '40.4168', lon: '-3.7038' },
      'lat and lon must be inside the service area (Catalonia)',
    ],
    [
      { q: 'sants', types: 'ADDRESS,BUS' },
      'each value in types must be one of the following values: ADDRESS, STREET, LOCALITY, PLACE, ROAD_KM',
    ],
    [{ q: 'sants', types: 'PLACE,PLACE' }, 'types must not repeat a value'],
  ])('rejects %j', async (query, message) => {
    const { errors } = await validateQuery(AutocompleteQueryDto, query);
    expect(errors).toContain(message);
  });

  it('rejects a missing text', async () => {
    const { errors } = await validateQuery(AutocompleteQueryDto, {});
    expect(errors).toContain('q must be a string');
  });

  it('counts the text after sanitising it', async () => {
    const { errors } = await validateQuery(AutocompleteQueryDto, {
      q: '\u0000 ab \t\u0000',
    });
    expect(errors).toEqual(['q must be longer than or equal to 3 characters']);
  });
});

describe('GeocodingSearchQueryDto', () => {
  it('has a larger limit than autocomplete', async () => {
    expect(
      (await validateQuery(GeocodingSearchQueryDto, { q: 'sants' })).value,
    ).toEqual({ q: 'sants', limit: GEOCODING_SEARCH_DEFAULT_LIMIT });
    expect(
      (
        await validateQuery(GeocodingSearchQueryDto, {
          q: 'sants',
          limit: '20',
        })
      ).value?.limit,
    ).toBe(20);
    expect(
      (
        await validateQuery(GeocodingSearchQueryDto, {
          q: 'sants',
          limit: '21',
        })
      ).errors,
    ).toEqual(['limit must not be greater than 20']);
  });
});

describe('ReverseGeocodingQueryDto', () => {
  it('converts the point and sets the defaults', async () => {
    const { value } = await validateQuery(ReverseGeocodingQueryDto, {
      lat: '41.4036',
      lon: '2.1744',
    });
    expect(value).toEqual({
      lat: 41.4036,
      lon: 2.1744,
      radius: REVERSE_DEFAULT_RADIUS,
      limit: REVERSE_DEFAULT_LIMIT,
    });
  });

  it.each([
    [{}, 'lat must be a latitude string or number'],
    [{ lat: '41.4036' }, 'lon must be a longitude string or number'],
    [
      { lat: '40.4168', lon: '-3.7038' },
      'lat and lon must be inside the service area (Catalonia)',
    ],
    [
      { lat: '41.4', lon: '2.17', radius: '1001' },
      'radius must not be greater than 1000',
    ],
    [
      { lat: '41.4', lon: '2.17', limit: '6' },
      'limit must not be greater than 5',
    ],
  ])('rejects %j', async (query, message) => {
    const { errors } = await validateQuery(ReverseGeocodingQueryDto, query);
    expect(errors).toContain(message);
  });
});
