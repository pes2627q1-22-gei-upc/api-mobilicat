import { HttpService } from '@nestjs/axios';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { of, throwError } from 'rxjs';
import { GeocodingResultType } from '../../enums/geocoding-result-type.enum';
import {
  ICGC_AUTOCOMPLETE_PATH,
  ICGC_REVERSE_PATH,
  ICGC_SEARCH_PATH,
  IcgcGeocodingProvider,
} from './icgc-geocoding.provider';
import { ADDRESS, feature, LOCALITY, PLACE, ROAD_KM } from './icgc.fixture';
import type { IcgcFeature } from './icgc-response.interface';

const collection = (features: IcgcFeature[]) => ({
  data: { type: 'FeatureCollection', features },
});

function httpError(status?: number): AxiosError {
  const response =
    status === undefined
      ? undefined
      : ({
          status,
          statusText: '',
          headers: {},
          config: { headers: new AxiosHeaders() },
          data: '',
        } as AxiosResponse);
  return new AxiosError(
    status === undefined ? 'timeout of 3000ms exceeded' : 'Request failed',
    status === undefined ? 'ECONNABORTED' : 'ERR_BAD_RESPONSE',
    undefined,
    undefined,
    response,
  );
}

describe('IcgcGeocodingProvider', () => {
  let provider: IcgcGeocodingProvider;
  const get = jest.fn();

  beforeEach(async () => {
    get.mockReset();
    const moduleRef = await Test.createTestingModule({
      providers: [
        IcgcGeocodingProvider,
        { provide: HttpService, useValue: { get } },
      ],
    }).compile();
    provider = moduleRef.get(IcgcGeocodingProvider);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('autocomplete and search', () => {
    it('sends the text, the focus, the layers and 40 per layer with a focus', async () => {
      get.mockReturnValue(of(collection([])));

      await provider.autocomplete({
        text: 'mallorca 401',
        focus: { lat: 41.39, lon: 2.17 },
        limit: 5,
        types: [GeocodingResultType.ADDRESS, GeocodingResultType.PLACE],
      });

      expect(get).toHaveBeenCalledWith(ICGC_AUTOCOMPLETE_PATH, {
        params: {
          text: 'mallorca 401',
          layers: 'address,topo2',
          size: 40,
          'focus.point.lat': 41.39,
          'focus.point.lon': 2.17,
        },
      });
    });

    it('uses /cerca for search, without focus and with limit per layer when none is given', async () => {
      get.mockReturnValue(of(collection([])));

      await provider.search({ text: 'sagrada familia', limit: 10 });

      expect(get).toHaveBeenCalledWith(ICGC_SEARCH_PATH, {
        params: {
          text: 'sagrada familia',
          layers: 'address,topo1,topo2,pk',
          size: 10,
        },
      });
    });

    it('mixes the layers, puts the best text matches first and cuts to the limit', async () => {
      // ICGC sends the layers one after the other
      get.mockReturnValue(
        of(
          collection([
            feature('address', 'Carrer de Santa Anna, Barcelona'),
            feature('address', 'Carrer de Santa Llúcia, Barcelona'),
            feature('topo1', 'Sants, Barcelona'),
            feature('topo1', 'Sant Adrià de Besòs'),
            feature('topo2', 'Estació de Sants, Barcelona'),
          ]),
        ),
      );

      const results = await provider.autocomplete({ text: 'sants', limit: 3 });

      expect(results.map((result) => result.label)).toEqual([
        'Sants, Barcelona',
        'Estació de Sants, Barcelona',
        'Carrer de Santa Anna, Barcelona',
      ]);
    });

    it('with a focus, puts the nearer of two equally good matches first', async () => {
      get.mockReturnValue(
        of(
          collection([
            feature('topo1', 'Plaça de Catalunya, Terrassa', {
              distancia: 23.5,
            }),
            feature('topo2', 'Metro Catalunya, Barcelona', { distancia: 0.28 }),
            feature('topo2', 'Estació Plaça de Catalunya, Barcelona', {
              distancia: 0.47,
            }),
          ]),
        ),
      );

      const results = await provider.autocomplete({
        text: 'pl catalunya',
        focus: { lat: 41.3851, lon: 2.1734 },
        limit: 5,
      });

      expect(results.map((result) => result.distance)).toEqual([
        470, 23500, 280,
      ]);
    });

    it('drops unusable features and the types not asked for', async () => {
      get.mockReturnValue(
        of(
          collection([
            ADDRESS,
            feature('address', 'Carrer Major, Girona', { portal: '' }),
            feature('topo2', 'Broken', {}, null),
          ]),
        ),
      );

      const results = await provider.search({
        text: 'carrer',
        limit: 10,
        types: [GeocodingResultType.STREET],
      });

      expect(results.map((result) => result.type)).toEqual([
        GeocodingResultType.STREET,
      ]);
    });

    it('with a focus, finds an exact match that ICGC puts far down the list', async () => {
      // As ICGC answers `carrer de sants` near Plaça de Catalunya: nearby
      // partial matches first, the real street 32nd
      const nearby = Array.from({ length: 31 }, (_, i) =>
        feature('address', `Carrer de Santa Anna ${i}, Barcelona`, {
          portal: '',
          distancia: 0.25 + i / 100,
        }),
      );
      get.mockReturnValue(
        of(
          collection([
            ...nearby,
            feature('address', 'Carrer de Sants, Barcelona', {
              portal: '',
              distancia: 2.777,
            }),
          ]),
        ),
      );

      const results = await provider.autocomplete({
        text: 'carrer de sants',
        focus: { lat: 41.387, lon: 2.17 },
        limit: 5,
      });

      expect(get.mock.calls[0][1].params.size).toBe(40);
      expect(results).toHaveLength(5);
      expect(results[0].label).toBe('Carrer de Sants, Barcelona');
    });

    it('asks ICGC for 40 per layer at most', async () => {
      get.mockReturnValue(of(collection([])));

      await provider.search({ text: 'sants', limit: 100 });

      expect(get.mock.calls[0][1].params.size).toBe(40);
    });
  });

  describe('reverse', () => {
    it('sends the point and the radius in kilometres, and sorts by distance', async () => {
      get.mockReturnValue(
        of(
          collection([
            feature('address', 'Carrer de Provença 450, Barcelona', {
              portal: '450',
              distancia: 0.055,
            }),
            PLACE,
            LOCALITY,
          ]),
        ),
      );

      const results = await provider.reverse({
        point: { lat: 41.4036, lon: 2.1744 },
        radius: 500,
        limit: 2,
      });

      expect(get).toHaveBeenCalledWith(ICGC_REVERSE_PATH, {
        params: {
          lat: 41.4036,
          lon: 2.1744,
          'boundary.circle.radius': 0.5,
          layers: 'address,topo1,topo2,pk',
          size: 2,
        },
      });
      expect(results.map((result) => result.distance)).toEqual([10, 55]);
    });

    it('answers an empty list when nothing is near', async () => {
      get.mockReturnValue(of(collection([])));

      await expect(
        provider.reverse({
          point: { lat: 41.3, lon: 2.4 },
          radius: 1000,
          limit: 1,
        }),
      ).resolves.toEqual([]);
    });

    it('puts results without distance last', async () => {
      get.mockReturnValue(of(collection([ROAD_KM, PLACE])));

      const results = await provider.reverse({
        point: { lat: 41.4036, lon: 2.1744 },
        radius: 1000,
        limit: 5,
      });

      expect(results.map((result) => result.type)).toEqual([
        GeocodingResultType.PLACE,
        GeocodingResultType.ROAD_KM,
      ]);
    });
  });

  describe('malformed features', () => {
    // One good feature among entries that are not features or are broken
    const MIXED = [
      null,
      42,
      'Feature',
      [ADDRESS],
      { ...ADDRESS, properties: 'address' },
      feature('topo2', 'X', { etiqueta: 5 }),
      ADDRESS,
    ];

    it.each([
      [
        'autocomplete',
        (p: IcgcGeocodingProvider) =>
          p.autocomplete({ text: 'mallorca', limit: 5 }),
      ],
      [
        'search',
        (p: IcgcGeocodingProvider) => p.search({ text: 'mallorca', limit: 5 }),
      ],
      [
        'reverse',
        (p: IcgcGeocodingProvider) =>
          p.reverse({
            point: { lat: 41.4, lon: 2.17 },
            radius: 1000,
            limit: 5,
          }),
      ],
    ])('%s skips them and answers the valid ones', async (_, call) => {
      const warn = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      get.mockReturnValue(of({ data: { features: MIXED } }));

      const results = await call(provider);

      expect(results.map((result) => result.label)).toEqual([
        'Carrer de Mallorca 401, Barcelona',
      ]);
      // null, 42, 'Feature' and the array are not objects
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('4 malformed features'),
      );
    });

    it('does not warn when every entry is an object', async () => {
      const warn = jest.spyOn(Logger.prototype, 'warn');
      get.mockReturnValue(of(collection([ADDRESS])));

      await provider.search({ text: 'mallorca', limit: 5 });

      expect(warn).not.toHaveBeenCalled();
    });
  });

  describe('errors', () => {
    const query = { text: 'sants', limit: 5 };

    it('throws a 503 when ICGC does not answer in time, without logging the query', async () => {
      const error = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      get.mockReturnValue(throwError(() => httpError()));

      await expect(provider.autocomplete(query)).rejects.toThrow(
        new ServiceUnavailableException('Geocoding service is not reachable'),
      );
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining('timeout of 3000ms exceeded'),
      );
      expect(error).not.toHaveBeenCalledWith(expect.stringContaining('sants'));
    });

    it('throws a 503 when ICGC answers with an error status', async () => {
      const error = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      get.mockReturnValue(throwError(() => httpError(500)));

      await expect(provider.search(query)).rejects.toThrow(
        new ServiceUnavailableException('Geocoding service is not reachable'),
      );
      expect(error).toHaveBeenCalledWith(expect.stringContaining('status 500'));
    });

    it('throws a 503 asking to retry later when ICGC rate limits us', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      get.mockReturnValue(throwError(() => httpError(429)));

      await expect(provider.search(query)).rejects.toThrow(
        new ServiceUnavailableException(
          'Geocoding service is busy, try again later',
        ),
      );
    });

    it.each([
      ['an HTML page', '<html>Maintenance</html>'],
      ['no features', { type: 'FeatureCollection' }],
      ['features that are not a list', { features: { 0: ADDRESS } }],
      ['nothing', null],
    ])('throws a 503 when ICGC answers %s', async (_, data) => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      get.mockReturnValue(of({ data }));

      await expect(provider.autocomplete(query)).rejects.toThrow(
        new ServiceUnavailableException(
          'Geocoding service returned an invalid response',
        ),
      );
    });
  });
});
