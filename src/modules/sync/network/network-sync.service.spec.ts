import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Agency } from '../../../database/entities/gtfs/agency.entity';
import { Route } from '../../../database/entities/gtfs/route.entity';
import { StopRoute } from '../../../database/entities/gtfs/stop-route.entity';
import { Stop } from '../../../database/entities/gtfs/stop.entity';
import { Location } from '../../../database/entities/location/location.entity';
import { TRoute } from '../../../database/enums';
import type { OtpRoute } from '../../otp/interfaces/otp-route.interface';
import type { OtpStop } from '../../otp/interfaces/otp-stop.interface';
import { OtpService } from '../../otp/otp.service';
import { NetworkSyncService, toNetwork } from './network-sync.service';

const catalunya: OtpStop = {
  gtfsId: '2:PC',
  code: '101',
  name: 'Catalunya',
  desc: null,
  lat: 41.3866,
  lon: 2.1689,
  wheelchairBoarding: 'POSSIBLE',
};
const provenca: OtpStop = {
  gtfsId: '2:PR',
  code: null,
  name: 'Provença',
  desc: '',
  lat: 41.393,
  lon: 2.157,
  wheelchairBoarding: 'NO_INFORMATION',
};
const l6: OtpRoute = {
  gtfsId: '2:L6',
  shortName: 'L6',
  longName: 'Reina Elisenda - Pl. Catalunya',
  mode: 'SUBWAY',
  color: '7A88BF',
  textColor: null,
  desc: null,
  stops: [catalunya, provenca],
};
const s5: OtpRoute = {
  gtfsId: '2:S5',
  shortName: 'S5',
  longName: null,
  mode: 'RAIL',
  color: null,
  textColor: 'FFFFFF',
  desc: 'Sant Cugat',
  stops: [catalunya],
};

describe('toNetwork', () => {
  it('maps the routes to our rows', () => {
    const { routes } = toNetwork([l6, s5]);

    expect([...routes.values()]).toEqual([
      {
        sourceId: 'L6',
        routeShortName: 'L6',
        routeLongName: 'Reina Elisenda - Pl. Catalunya',
        routeType: TRoute.SUBWAY,
        routeColor: 0x7a88bfff,
        routeTextColor: 0x000000ff,
        routeDesc: null,
      },
      {
        sourceId: 'S5',
        routeShortName: 'S5',
        routeLongName: null,
        routeType: TRoute.RAIL,
        routeColor: 0xffffffff,
        routeTextColor: 0xffffffff,
        routeDesc: 'Sant Cugat',
      },
    ]);
  });

  it('uses the GTFS id as the short name of a route without names', () => {
    const { routes } = toNetwork([{ ...s5, shortName: null, longName: null }]);

    expect(routes.get('S5')?.routeShortName).toBe('S5');
  });

  it('maps each stop once, with every route that calls at it', () => {
    const { stops, routesOfStop } = toNetwork([l6, s5]);

    expect([...stops.values()]).toEqual([
      {
        sourceId: 'PC',
        stopCode: '101',
        stopName: 'Catalunya',
        stopDesc: null,
        isWheelchairBoarding: true,
        geom: { type: 'Point', coordinates: [2.1689, 41.3866] },
      },
      {
        sourceId: 'PR',
        stopCode: null,
        stopName: 'Provença',
        stopDesc: null,
        isWheelchairBoarding: null,
        geom: { type: 'Point', coordinates: [2.157, 41.393] },
      },
    ]);
    expect(routesOfStop.get('PC')).toEqual(new Set(['L6', 'S5']));
    expect(routesOfStop.get('PR')).toEqual(new Set(['L6']));
  });

  it('skips stops without coordinates', () => {
    const { stops, routesOfStop } = toNetwork([
      { ...l6, stops: [{ ...provenca, lat: null, lon: null }] },
    ]);

    expect(stops.size).toBe(0);
    expect(routesOfStop.size).toBe(0);
  });

  it('skips routes of modes we cannot store, with their stops', () => {
    const network = toNetwork([{ ...s5, mode: 'AIRPLANE', stops: [provenca] }]);

    expect(network.routes.size).toBe(0);
    expect(network.stops.size).toBe(0);
    expect(network.skippedModes).toEqual(new Set(['AIRPLANE']));
  });
});

describe('NetworkSyncService', () => {
  let service: NetworkSyncService;
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;
  const getAgencyRoutes = jest.fn();
  const agenciesRepo = { find: jest.fn() };
  const stopsRepo = { count: jest.fn() };
  const manager = {
    find: jest.fn(),
    upsert: jest.fn(),
    query: jest.fn(),
    insert: jest.fn(),
  };
  const transaction = jest.fn();
  const fgc = { agencyId: 'agency-fgc', sourceId: '2:2' };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    transaction.mockImplementation((work: (m: typeof manager) => unknown) =>
      work(manager),
    );
    agenciesRepo.find.mockResolvedValue([fgc]);
    manager.find.mockImplementation((entity: unknown) =>
      Promise.resolve(
        entity === Stop
          ? [{ locationId: 'location-pc', sourceId: 'PC' }]
          : [
              { routeId: 'route-l6', sourceId: 'L6' },
              { routeId: 'route-s5', sourceId: 'S5' },
              { routeId: 'route-old', sourceId: 'OLD' },
            ],
      ),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        NetworkSyncService,
        { provide: OtpService, useValue: { getAgencyRoutes } },
        { provide: DataSource, useValue: { transaction } },
        { provide: getRepositoryToken(Agency), useValue: agenciesRepo },
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
      ],
    }).compile();

    service = moduleRef.get(NetworkSyncService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('sync', () => {
    it('asks OTP for the routes of each agency in OTP', async () => {
      getAgencyRoutes.mockResolvedValue([]);

      await service.sync();

      expect(agenciesRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ select: { agencyId: true, sourceId: true } }),
      );
      expect(getAgencyRoutes).toHaveBeenCalledWith('2:2');
    });

    it('upserts the locations and stops, keeping their location_id', async () => {
      getAgencyRoutes.mockResolvedValue([l6, s5]);

      await service.sync();

      const [, locations] = manager.upsert.mock.calls.find(
        ([entity]) => entity === Location,
      ) as [unknown, { locationId: string }[]];
      const newLocationId = locations[1].locationId;
      expect(newLocationId).not.toBe('location-pc');
      expect(manager.upsert).toHaveBeenCalledWith(
        Location,
        [
          {
            locationId: 'location-pc',
            geom: { type: 'Point', coordinates: [2.1689, 41.3866] },
          },
          {
            locationId: newLocationId,
            geom: { type: 'Point', coordinates: [2.157, 41.393] },
          },
        ],
        { conflictPaths: ['locationId'], skipUpdateIfNoValuesChanged: true },
      );
      expect(manager.upsert).toHaveBeenCalledWith(
        Stop,
        [
          expect.objectContaining({
            locationId: 'location-pc',
            agencyId: 'agency-fgc',
            sourceId: 'PC',
          }),
          expect.objectContaining({
            locationId: newLocationId,
            agencyId: 'agency-fgc',
            sourceId: 'PR',
          }),
        ],
        {
          conflictPaths: ['agencyId', 'sourceId'],
          skipUpdateIfNoValuesChanged: true,
        },
      );
    });

    it('upserts the routes of the agency', async () => {
      getAgencyRoutes.mockResolvedValue([l6, s5]);

      await service.sync();

      expect(manager.upsert).toHaveBeenCalledWith(
        Route,
        [
          expect.objectContaining({ agencyId: 'agency-fgc', sourceId: 'L6' }),
          expect.objectContaining({ agencyId: 'agency-fgc', sourceId: 'S5' }),
        ],
        {
          conflictPaths: ['agencyId', 'sourceId'],
          skipUpdateIfNoValuesChanged: true,
        },
      );
    });

    it('replaces the stop_routes of the agency', async () => {
      getAgencyRoutes.mockResolvedValue([l6, s5]);

      await service.sync();

      expect(manager.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM "stop_routes"'),
        ['agency-fgc'],
      );
      const [, links] = manager.insert.mock.calls[0] as [
        unknown,
        { stopId: string; routeId: string }[],
      ];
      expect(manager.insert).toHaveBeenCalledWith(StopRoute, links);
      expect(links).toEqual([
        { stopId: 'location-pc', routeId: 'route-l6' },
        { stopId: 'location-pc', routeId: 'route-s5' },
        {
          stopId: expect.not.stringMatching('location-pc'),
          routeId: 'route-l6',
        },
      ]);
    });

    it('warns about routes and stops no longer in OTP without deleting them', async () => {
      getAgencyRoutes.mockResolvedValue([{ ...s5, stops: [provenca] }]);

      await service.sync();

      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('2 routes and 1 stops no longer in OTP'),
      );
    });

    it('leaves an agency untouched when OTP has no routes for it', async () => {
      getAgencyRoutes.mockResolvedValue([]);

      await service.sync();

      expect(transaction).not.toHaveBeenCalled();
    });

    it('stops at the first OTP error and does not throw', async () => {
      agenciesRepo.find.mockResolvedValue([fgc, { ...fgc, sourceId: '5:5' }]);
      getAgencyRoutes.mockRejectedValue(new Error('connect ECONNREFUSED'));

      await expect(service.sync()).resolves.toBeUndefined();
      expect(getAgencyRoutes).toHaveBeenCalledTimes(1);
      expect(error).toHaveBeenCalled();
    });

    it('goes on with the next agency after a database error', async () => {
      agenciesRepo.find.mockResolvedValue([fgc, { ...fgc, sourceId: '5:5' }]);
      getAgencyRoutes.mockResolvedValue([l6]);
      transaction.mockRejectedValueOnce(new Error('deadlock detected'));

      await service.sync();

      expect(transaction).toHaveBeenCalledTimes(2);
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining('2:2'),
        expect.any(String),
      );
    });

    it('skips a run while another one is in progress', async () => {
      let finish!: (value: unknown) => void;
      agenciesRepo.find.mockReturnValue(
        new Promise((resolve) => (finish = resolve)),
      );

      const first = service.sync();
      await service.sync();
      finish([]);
      await first;

      expect(agenciesRepo.find).toHaveBeenCalledTimes(1);
    });
  });

  describe('isEmpty', () => {
    it('is true when there are no stops', async () => {
      stopsRepo.count.mockResolvedValue(0);

      await expect(service.isEmpty()).resolves.toBe(true);
    });

    it('is false when there are stops', async () => {
      stopsRepo.count.mockResolvedValue(3);

      await expect(service.isEmpty()).resolves.toBe(false);
    });
  });
});
