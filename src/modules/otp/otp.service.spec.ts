import { HttpService } from '@nestjs/axios';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { OTP_GRAPHQL_PATH, OTP_HEALTH_PATH, OtpService } from './otp.service';
import { of, throwError } from 'rxjs';

describe('OtpService', () => {
  let service: OtpService;
  const post = jest.fn();
  const get = jest.fn();

  beforeEach(async () => {
    post.mockReset();
    get.mockReset();

    const moduleRef = await Test.createTestingModule({
      providers: [
        OtpService,
        { provide: HttpService, useValue: { post, get } },
      ],
    }).compile();

    service = moduleRef.get(OtpService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('posts the query to the GraphQL endpoint and returns its data', async () => {
    post.mockReturnValue(of({ data: { data: { agencies: [] } } }));

    const data = await service.graphql('{ agencies { gtfsId } }', { a: 1 });

    expect(post).toHaveBeenCalledWith(OTP_GRAPHQL_PATH, {
      query: '{ agencies { gtfsId } }',
      variables: { a: 1 },
    });
    expect(data).toEqual({ agencies: [] });
  });

  it('throws a 503 and logs the error messages when there is no data', async () => {
    const error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    post.mockReturnValue(
      of({ data: { data: null, errors: [{ message: 'Syntax error' }] } }),
    );

    await expect(service.graphql('{ nope }')).rejects.toThrow(
      new ServiceUnavailableException('OpenTripPlanner query failed'),
    );
    expect(error).toHaveBeenCalledWith(expect.stringContaining('Syntax error'));
  });

  it('throws a 503 when OTP is not reachable', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    post.mockReturnValue(
      throwError(() => new Error('connect ECONNREFUSED 127.0.0.1:8080')),
    );

    await expect(service.graphql('{ agencies { gtfsId } }')).rejects.toThrow(
      new ServiceUnavailableException('OpenTripPlanner is not reachable'),
    );
  });

  it('logs partial errors and still returns the data', async () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    post.mockReturnValue(
      of({
        data: {
          data: { feeds: [] },
          errors: [{ message: 'feed_info is null' }],
        },
      }),
    );

    await expect(service.graphql('{ feeds { feedId } }')).resolves.toEqual({
      feeds: [],
    });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('feed_info is null'),
    );
  });

  it('getAgencies returns the agencies of the response', async () => {
    const agency = {
      gtfsId: '2:2',
      name: 'FGC',
      url: 'https://www.fgc.cat',
      timezone: 'Europe/Madrid',
      phone: null,
      fareUrl: null,
    };
    post.mockReturnValue(of({ data: { data: { agencies: [agency] } } }));

    await expect(service.getAgencies()).resolves.toEqual([agency]);
  });

  describe('checkHealth', () => {
    const httpError = (status: number, data: string) =>
      new AxiosError(
        `Request failed with status code ${status}`,
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        {
          status,
          data,
          headers: {},
          config: { headers: new AxiosHeaders() },
        } as AxiosResponse,
      );

    it('resolves when OTP answers 200', async () => {
      get.mockReturnValue(of({ data: '{ "status" : "UP" }' }));
      const { signal } = new AbortController();

      await expect(service.checkHealth(signal)).resolves.toBeUndefined();
      expect(get).toHaveBeenCalledWith(OTP_HEALTH_PATH, {
        responseType: 'text',
        signal,
      });
    });

    it('throws with the updaters OTP is waiting for', async () => {
      get.mockReturnValue(
        throwError(() =>
          httpError(404, 'Graph ready, waiting for updaters: [bicing]\n'),
        ),
      );

      await expect(service.checkHealth()).rejects.toThrow(
        'OTP is not ready (HTTP 404): Graph ready, waiting for updaters: [bicing]',
      );
    });

    it('rethrows errors without a response (e.g. connection refused)', async () => {
      const error = new AxiosError('connect ECONNREFUSED', 'ECONNREFUSED');
      get.mockReturnValue(throwError(() => error));

      await expect(service.checkHealth()).rejects.toBe(error);
    });
  });
  describe('getAgencyRoutes', () => {
    it('asks for the agency and returns its routes', async () => {
      const route = { gtfsId: '2:L6', shortName: 'L6', stops: [] };
      post.mockReturnValue(
        of({ data: { data: { agency: { routes: [route] } } } }),
      );

      await expect(service.getAgencyRoutes('2:2')).resolves.toEqual([route]);
      expect(post).toHaveBeenCalledWith(OTP_GRAPHQL_PATH, {
        query: expect.stringContaining('agency(id: $id)'),
        variables: { id: '2:2' },
      });
    });

    it('returns an empty list when OTP does not know the agency', async () => {
      post.mockReturnValue(of({ data: { data: { agency: null } } }));

      await expect(service.getAgencyRoutes('9:9')).resolves.toEqual([]);
    });
  });

  describe('planRoutes', () => {
    const request = {
      origin: { lat: 41.38, lon: 2.17 },
      destination: { lat: 41.4, lon: 2.17 },
      dateTime: { earliestDeparture: '2026-11-19T15:00:00.000Z' },
      modes: { directOnly: true, direct: ['WALK' as const] },
      first: 3,
    };

    it('sends the search as planConnection variables', async () => {
      const node = { legs: [] };
      post.mockReturnValue(
        of({
          data: { data: { planConnection: { edges: [{ node }, null] } } },
        }),
      );

      await expect(service.planRoutes(request)).resolves.toEqual([node]);
      expect(post).toHaveBeenCalledWith(OTP_GRAPHQL_PATH, {
        query: expect.stringContaining('planConnection('),
        variables: {
          origin: {
            location: { coordinate: { latitude: 41.38, longitude: 2.17 } },
          },
          destination: {
            location: { coordinate: { latitude: 41.4, longitude: 2.17 } },
          },
          dateTime: request.dateTime,
          modes: request.modes,
          first: 3,
        },
      });
    });

    it('sends the preferences, and none when there are not any', async () => {
      const preferences = {
        transit: { transfer: { cost: 600 } },
        accessibility: { wheelchair: { enabled: true } },
      };
      post.mockReturnValue(
        of({ data: { data: { planConnection: { edges: [] } } } }),
      );

      await service.planRoutes({ ...request, preferences });
      await service.planRoutes(request);

      const [withThem, without] = post.mock.calls.map(
        ([, body]) => JSON.parse(JSON.stringify(body)).variables,
      );
      expect(withThem.preferences).toEqual(preferences);
      expect(without).not.toHaveProperty('preferences');
      expect(post.mock.calls[0][1].query).toContain(
        'preferences: $preferences',
      );
    });

    it('returns no itineraries when OTP finds none', async () => {
      post.mockReturnValue(
        of({ data: { data: { planConnection: { edges: [] } } } }),
      );

      await expect(service.planRoutes(request)).resolves.toEqual([]);
    });

    it('throws a 503 when the search itself failed', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      post.mockReturnValue(
        of({
          data: {
            data: { planConnection: null },
            errors: [{ message: 'BIKE_RENTAL needs WALK' }],
          },
        }),
      );

      await expect(service.planRoutes(request)).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });
});
