import {
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NearbyQueryDto } from '../../common/dto/nearby-query.dto';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { TAgencyType, TStatus } from '../../database/enums';
import type { OtpRentalStationStatus } from '../otp/interfaces/otp-rental-station.interface';
import { OtpService } from '../otp/otp.service';
import { ProvidersService } from '../providers/providers.service';
import { StationsService, toStatus } from './stations.service';

const BICING = '0c4b7a10-0000-4000-8000-0000000000b1';
const AMBICI = '0c4b7a10-0000-4000-8000-0000000000a1';

function station(
  locationId: string,
  agencyId: string,
  feedId: string,
  sourceId: string,
): DockingStation {
  return {
    locationId,
    agencyId,
    sourceId,
    name: `Station ${sourceId}`,
    shortName: null,
    capacity: 20,
    isChargingStation: false,
    location: {
      locationId,
      geom: { type: 'Point', coordinates: [2.17, 41.39] },
    },
    agency: {
      agencyId,
      otpFeedId: feedId,
      agencyType: TAgencyType.BIKE_SHARING,
    },
  } as unknown as DockingStation;
}

const granVia = station(
  'a0000000-0000-4000-8000-000000000001',
  BICING,
  'bicing',
  '1',
);
const diagonal = station(
  'a0000000-0000-4000-8000-000000000002',
  AMBICI,
  'ambici',
  '150867939',
);

const granViaStatus: OtpRentalStationStatus = {
  stationId: 'bicing:1',
  operative: true,
  realtime: true,
  allowPickup: true,
  allowDropoff: false,
  rentalUris: { android: null, ios: null, web: null },
  availableVehicles: {
    total: 6,
    byType: [
      {
        count: 3,
        vehicleType: { formFactor: 'BICYCLE', propulsionType: 'HUMAN' },
      },
      {
        count: 1,
        vehicleType: { formFactor: 'BICYCLE', propulsionType: 'HUMAN' },
      },
      {
        count: 2,
        vehicleType: {
          formFactor: 'BICYCLE',
          propulsionType: 'ELECTRIC_ASSIST',
        },
      },
    ],
  },
  availableSpaces: {
    total: 30,
    byType: [
      {
        count: 30,
        vehicleType: { formFactor: 'BICYCLE', propulsionType: 'HUMAN' },
      },
      {
        count: 30,
        vehicleType: { formFactor: 'BICYCLE', propulsionType: 'HUMAN' },
      },
    ],
  },
};

function nearby(query: Partial<NearbyQueryDto> = {}): NearbyQueryDto {
  return Object.assign(new NearbyQueryDto(), query);
}

describe('toStatus', () => {
  it('adds up repeated vehicle types and shares the docks', () => {
    const status = toStatus(granViaStatus);

    expect(status).toEqual({
      numBikesAvailable: 6,
      numBikesDisabled: null,
      numDocksAvailable: 30,
      numDocksDisabled: null,
      vehicleTypesAvailable: { BICYCLE_HUMAN: 4, BICYCLE_ELECTRIC_ASSIST: 2 },
      vehicleDocksAvailable: { BICYCLE_HUMAN: 30 },
      status: TStatus.IN_SERVICE,
      isInstalled: true,
      isRenting: true,
      isReturning: false,
    });
  });

  it('maps a station that is not operative to STOPPED', () => {
    expect(toStatus({ ...granViaStatus, operative: false })?.status).toBe(
      TStatus.STOPPED,
    );
  });

  it('gives no status when OTP has no counts for the station', () => {
    expect(toStatus({ ...granViaStatus, availableVehicles: null })).toBeNull();
    expect(toStatus({ ...granViaStatus, availableSpaces: null })).toBeNull();
  });

  it('gives no status when the counts are not live (OTP makes them up)', () => {
    expect(toStatus({ ...granViaStatus, realtime: false })).toBeNull();
    expect(toStatus({ ...granViaStatus, realtime: null })).toBeNull();
  });

  it('treats missing flags as false', () => {
    expect(
      toStatus({
        ...granViaStatus,
        operative: null,
        allowPickup: null,
        allowDropoff: null,
      }),
    ).toMatchObject({
      status: TStatus.STOPPED,
      isInstalled: false,
      isRenting: false,
      isReturning: false,
    });
  });
});

describe('StationsService', () => {
  let service: StationsService;
  const qb = {
    innerJoinAndSelect: jest.fn(),
    where: jest.fn(),
    andWhere: jest.fn(),
    addSelect: jest.fn(),
    setParameters: jest.fn(),
    orderBy: jest.fn(),
    getMany: jest.fn(),
    getRawAndEntities: jest.fn(),
  };
  const stationsRepo = { createQueryBuilder: jest.fn(), findOne: jest.fn() };
  const providersService = { findOneOrFail: jest.fn() };
  const otpService = { getRentalStationStatuses: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    for (const method of [
      'innerJoinAndSelect',
      'where',
      'andWhere',
      'addSelect',
      'setParameters',
      'orderBy',
    ] as const) {
      qb[method].mockReturnValue(qb);
    }
    stationsRepo.createQueryBuilder.mockReturnValue(qb);
    otpService.getRentalStationStatuses.mockResolvedValue([granViaStatus]);

    const moduleRef = await Test.createTestingModule({
      providers: [
        StationsService,
        { provide: getRepositoryToken(DockingStation), useValue: stationsRepo },
        { provide: ProvidersService, useValue: providersService },
        { provide: OtpService, useValue: otpService },
      ],
    }).compile();

    service = moduleRef.get(StationsService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('findAll', () => {
    it('without a point: every bike sharing station, grouped by agency', async () => {
      qb.getMany.mockResolvedValue([diagonal, granVia]);

      const result = await service.findAll(nearby());

      expect(qb.where).toHaveBeenCalledWith('agency.agencyType = :type', {
        type: TAgencyType.BIKE_SHARING,
      });
      expect(qb.orderBy).toHaveBeenCalledWith('station.name', 'ASC');
      // One OTP query for all the stations, not a list of ids
      expect(otpService.getRentalStationStatuses).toHaveBeenCalledWith(
        undefined,
      );
      expect(Object.keys(result)).toEqual([AMBICI, BICING]);
      expect(result[BICING][0]).toMatchObject({
        stationId: granVia.locationId,
        sourceId: '1',
        geom: { type: 'Point', coordinates: [2.17, 41.39] },
        rentalUris: null,
        status: { numBikesAvailable: 6, isRenting: true },
      });
      expect(result[BICING][0].distance).toBeUndefined();
      // OTP does not know it: null status
      expect(result[AMBICI][0].status).toBeNull();
    });

    it('with a point: those within the radius, nearest first, with distance', async () => {
      qb.getRawAndEntities.mockResolvedValue({
        entities: [granVia],
        raw: [{ station_location_id: granVia.locationId, distance: 44.6 }],
      });

      const result = await service.findAll(
        nearby({ lat: 41.3874, lon: 2.1686, radius: 300 }),
      );

      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('ST_DWithin'),
      );
      expect(qb.setParameters).toHaveBeenCalledWith({
        lat: 41.3874,
        lon: 2.1686,
        radius: 300,
      });
      expect(qb.orderBy).toHaveBeenCalledWith('distance', 'ASC');
      expect(otpService.getRentalStationStatuses).toHaveBeenCalledWith([
        'bicing:1',
      ]);
      expect(result[BICING][0].distance).toBe(45);
    });

    it('still serves the stations, without status, when OTP is down', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      otpService.getRentalStationStatuses.mockRejectedValue(
        new ServiceUnavailableException('OpenTripPlanner is not reachable'),
      );
      qb.getMany.mockResolvedValue([granVia]);

      const result = await service.findAll(nearby());

      expect(result[BICING][0]).toMatchObject({
        stationId: granVia.locationId,
        rentalUris: null,
        status: null,
      });
    });

    it('one station without counts does not fail the list', async () => {
      otpService.getRentalStationStatuses.mockResolvedValue([
        { ...granViaStatus, availableVehicles: null },
      ]);
      qb.getMany.mockResolvedValue([diagonal, granVia]);

      const result = await service.findAll(nearby());

      expect(result[BICING][0].status).toBeNull();
      expect(result[AMBICI]).toHaveLength(1);
    });

    it('does not ask OTP when there are no stations', async () => {
      qb.getMany.mockResolvedValue([]);

      await expect(service.findAll(nearby())).resolves.toEqual({});
      expect(otpService.getRentalStationStatuses).not.toHaveBeenCalled();
    });
  });

  describe('findByAgency', () => {
    it('filters by agency after checking it exists', async () => {
      qb.getMany.mockResolvedValue([granVia]);

      const result = await service.findByAgency(BICING, nearby());

      expect(providersService.findOneOrFail).toHaveBeenCalledWith(BICING);
      expect(qb.andWhere).toHaveBeenCalledWith('station.agencyId = :agencyId', {
        agencyId: BICING,
      });
      expect(result).toHaveLength(1);
    });

    it('propagates the 404 of an unknown agency', async () => {
      providersService.findOneOrFail.mockRejectedValue(new NotFoundException());

      await expect(service.findByAgency(BICING, nearby())).rejects.toThrow(
        NotFoundException,
      );
      expect(stationsRepo.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('rentalUris', () => {
    it('keeps the links a feed gives', async () => {
      const uris = { android: 'a://1', ios: 'i://1', web: null };
      otpService.getRentalStationStatuses.mockResolvedValue([
        { ...granViaStatus, rentalUris: uris },
      ]);
      stationsRepo.findOne.mockResolvedValue(granVia);

      const result = await service.findOne(BICING, granVia.locationId);

      expect(result.rentalUris).toEqual(uris);
    });
  });

  describe('findOne', () => {
    it('returns the station with its live status', async () => {
      stationsRepo.findOne.mockResolvedValue(granVia);

      const result = await service.findOne(BICING, granVia.locationId);

      expect(otpService.getRentalStationStatuses).toHaveBeenCalledWith([
        'bicing:1',
      ]);
      expect(result.status?.numDocksAvailable).toBe(30);
    });

    it('returns the station without status when OTP is down', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      otpService.getRentalStationStatuses.mockRejectedValue(
        new ServiceUnavailableException('OpenTripPlanner is not reachable'),
      );
      stationsRepo.findOne.mockResolvedValue(granVia);

      const result = await service.findOne(BICING, granVia.locationId);

      expect(result.status).toBeNull();
    });

    it('throws NotFoundException for an unknown station', async () => {
      stationsRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne(BICING, granVia.locationId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
