import { HttpService } from '@nestjs/axios';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { of, throwError } from 'rxjs';
import { OTP_GRAPHQL_PATH, OtpService } from './otp.service';

describe('OtpService', () => {
  let service: OtpService;
  const post = jest.fn();

  beforeEach(async () => {
    post.mockReset();

    const moduleRef = await Test.createTestingModule({
      providers: [OtpService, { provide: HttpService, useValue: { post } }],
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
});
