import { HttpService } from '@nestjs/axios';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { of, throwError } from 'rxjs';
import { OTP_GRAPHQL_PATH, OTP_HEALTH_PATH, OtpService } from './otp.service';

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

  it('throws with the error messages when there is no data', async () => {
    post.mockReturnValue(
      of({ data: { data: null, errors: [{ message: 'Syntax error' }] } }),
    );

    await expect(service.graphql('{ nope }')).rejects.toThrow(
      'OTP GraphQL query failed: Syntax error',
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
});
