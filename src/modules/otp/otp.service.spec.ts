import { HttpService } from '@nestjs/axios';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { of } from 'rxjs';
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
});
