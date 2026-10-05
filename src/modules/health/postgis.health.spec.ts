import { Test } from '@nestjs/testing';
import { HealthIndicatorService } from '@nestjs/terminus';
import { DataSource } from 'typeorm';
import { PostgisHealthIndicator } from './postgis.health';

describe('PostgisHealthIndicator', () => {
  let indicator: PostgisHealthIndicator;
  const query = jest.fn();

  beforeEach(async () => {
    query.mockReset();

    const moduleRef = await Test.createTestingModule({
      providers: [
        PostgisHealthIndicator,
        HealthIndicatorService,
        { provide: DataSource, useValue: { query } },
      ],
    }).compile();

    indicator = moduleRef.get(PostgisHealthIndicator);
  });

  it('is up and reports the version when PostGIS is installed', async () => {
    query.mockResolvedValue([{ version: '3.6.0' }]);

    const result = await indicator.isHealthy('postgis');

    expect(query).toHaveBeenCalledWith(
      'SELECT postgis_lib_version() AS version',
    );
    expect(result).toMatchObject({
      postgis: { status: 'up', version: '3.6.0' },
    });
  });

  it('is down with the database error when PostGIS is not installed', async () => {
    query.mockRejectedValue(
      new Error('function postgis_lib_version() does not exist'),
    );

    const result = await indicator.isHealthy('postgis');

    expect(result).toMatchObject({
      postgis: {
        status: 'down',
        message: 'function postgis_lib_version() does not exist',
      },
    });
  });
});
