import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DockingStation } from '../../../database/entities/gbfs/docking-station.entity';
import { Agency } from '../../../database/entities/gtfs/agency.entity';
import { Location } from '../../../database/entities/location/location.entity';
import { TAgencyType } from '../../../database/enums';
import type { OtpRentalStation } from '../../otp/interfaces/otp-rental-station.interface';
import { OtpService } from '../../otp/otp.service';
import {
  BikeSharingSyncService,
  toBikeNetworks,
} from './bike-sharing-sync.service';

const AGENCY_ID = '11111111-1111-4111-8111-111111111111';
const KEPT_LOCATION_ID = '22222222-2222-4222-8222-222222222222';

function otpStation(
  stationId: string,
  overrides: Partial<OtpRentalStation> = {},
): OtpRentalStation {
  const networkId = stationId.split(':')[0];
  return {
    stationId,
    name: `Station ${stationId}`,
    lat: 41.39,
    lon: 2.17,
    capacity: 20,
    rentalNetwork: { networkId, url: `https://${networkId}.example` },
    ...overrides,
  };
}

describe('toBikeNetworks', () => {
  it('groups the stations by network, keyed by GBFS station_id', () => {
    const networks = toBikeNetworks([
      otpStation('bicing:1'),
      otpStation('ambici:150867939'),
      otpStation('bicing:2'),
    ]);

    expect(networks.map((network) => network.networkId)).toEqual([
      'bicing',
      'ambici',
    ]);
    expect([...networks[0].stations.keys()]).toEqual(['1', '2']);
  });

  it('skips stations without a network prefix or coordinates', () => {
    const networks = toBikeNetworks([
      otpStation('nocolon'),
      otpStation('bicing:3', { lat: null as unknown as number }),
    ]);

    expect(networks).toEqual([]);
  });
});

describe('BikeSharingSyncService', () => {
  let service: BikeSharingSyncService;
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;
  const getRentalStations = jest.fn();
  const manager = {
    query: jest.fn(),
    upsert: jest.fn(),
    find: jest.fn(),
    findOneOrFail: jest.fn(),
  };
  const dataSource = { transaction: jest.fn() };
  const repo = { count: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    dataSource.transaction.mockImplementation(
      (work: (m: typeof manager) => unknown) => work(manager),
    );
    manager.find.mockResolvedValue([]);
    manager.findOneOrFail.mockResolvedValue({ agencyId: AGENCY_ID });

    const moduleRef = await Test.createTestingModule({
      providers: [
        BikeSharingSyncService,
        { provide: OtpService, useValue: { getRentalStations } },
        { provide: DataSource, useValue: dataSource },
        { provide: getRepositoryToken(DockingStation), useValue: repo },
      ],
    }).compile();

    service = moduleRef.get(BikeSharingSyncService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('sync', () => {
    it('upserts each network as a bike sharing agency', async () => {
      getRentalStations.mockResolvedValue([
        otpStation('bicing:1'),
        otpStation('unknown:7'),
      ]);

      await service.sync();

      expect(manager.upsert).toHaveBeenCalledWith(
        Agency,
        expect.objectContaining({
          sourceId: 'bicing',
          otpFeedId: 'bicing',
          agencyType: TAgencyType.BIKE_SHARING,
          agencyName: 'Bicing',
          agencyTimezone: 'Europe/Madrid',
        }),
        { conflictPaths: ['sourceId'], skipUpdateIfNoValuesChanged: true },
      );
      // An unknown network falls back to its id and OTP's url
      expect(manager.upsert).toHaveBeenCalledWith(
        Agency,
        expect.objectContaining({
          sourceId: 'unknown',
          agencyName: 'unknown',
          agencyUrl: 'https://unknown.example',
        }),
        expect.anything(),
      );
    });

    it('upserts the stations with their locations, keeping known ids', async () => {
      getRentalStations.mockResolvedValue([
        otpStation('bicing:1', {
          name: ' GRAN VIA, 760 ',
          lat: 41.4,
          lon: 2.18,
          capacity: 46,
        }),
        otpStation('bicing:2', { capacity: -1 }),
      ]);
      manager.find.mockResolvedValue([
        { locationId: KEPT_LOCATION_ID, sourceId: '1' },
      ]);

      await service.sync();

      const locations = manager.upsert.mock.calls.find(
        ([entity]) => entity === Location,
      )?.[1] as { locationId: string; geom: unknown }[];
      expect(locations[0]).toEqual({
        locationId: KEPT_LOCATION_ID,
        geom: { type: 'Point', coordinates: [2.18, 41.4] },
      });
      expect(locations[1].locationId).not.toBe(KEPT_LOCATION_ID);

      const stations = manager.upsert.mock.calls.find(
        ([entity]) => entity === DockingStation,
      );
      expect(stations?.[1]).toEqual([
        {
          locationId: KEPT_LOCATION_ID,
          agencyId: AGENCY_ID,
          sourceId: '1',
          name: 'GRAN VIA, 760',
          capacity: 46,
        },
        expect.objectContaining({ sourceId: '2', capacity: null }),
      ]);
      expect(stations?.[2]).toEqual({
        conflictPaths: ['agencyId', 'sourceId'],
        skipUpdateIfNoValuesChanged: true,
      });
    });

    it('keeps and reports stations no longer in OTP', async () => {
      getRentalStations.mockResolvedValue([otpStation('bicing:1')]);
      manager.find.mockResolvedValue([
        { locationId: KEPT_LOCATION_ID, sourceId: 'gone' },
      ]);

      await service.sync();

      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('1 stations no longer in OTP'),
      );
    });

    it('keeps the current data when OTP returns no stations', async () => {
      getRentalStations.mockResolvedValue([]);

      await service.sync();

      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('locks the network before reading its stations', async () => {
      getRentalStations.mockResolvedValue([otpStation('bicing:1')]);

      await service.sync();

      expect(manager.query).toHaveBeenCalledWith(
        'SELECT pg_advisory_xact_lock(hashtext($1))',
        ['bike-sharing-sync:bicing'],
      );
      expect(manager.query.mock.invocationCallOrder[0]).toBeLessThan(
        manager.find.mock.invocationCallOrder[0],
      );
    });

    it('skips a network whose transaction fails and goes on', async () => {
      getRentalStations.mockResolvedValue([
        otpStation('bicing:1'),
        otpStation('ambici:2'),
      ]);
      dataSource.transaction.mockRejectedValueOnce(new Error('deadlock'));

      await expect(service.sync()).resolves.toBeUndefined();

      expect(error).toHaveBeenCalledWith(
        expect.stringContaining('bicing'),
        expect.any(String),
      );
      expect(dataSource.transaction).toHaveBeenCalledTimes(2);
    });

    it('logs and does not throw when OTP fails', async () => {
      getRentalStations.mockRejectedValue(new Error('connect ECONNREFUSED'));

      await expect(service.sync()).resolves.toBeUndefined();
      expect(error).toHaveBeenCalled();
    });

    it('skips a run while another one is in progress', async () => {
      let finish!: (value: unknown) => void;
      getRentalStations.mockReturnValue(
        new Promise((resolve) => (finish = resolve)),
      );

      const first = service.sync();
      await service.sync();
      finish([]);
      await first;

      expect(getRentalStations).toHaveBeenCalledTimes(1);
    });
  });

  describe('isEmpty', () => {
    it('is true when there are no docking stations', async () => {
      repo.count.mockResolvedValue(0);

      await expect(service.isEmpty()).resolves.toBe(true);
    });
  });
});
