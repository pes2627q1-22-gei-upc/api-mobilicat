import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In } from 'typeorm';
import { encodeJourneyId } from '../../common/helpers/journey-id.helper';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { OtpService } from '../otp/otp.service';
import { ProvidersService } from '../providers/providers.service';
import { VehicleStopStatus } from '../realtime/enums/vehicle-stop-status.enum';
import { TramVehiclesService } from './tram-vehicles.service';
import { VehiclesService } from './vehicles.service';

const FGC = '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e01';
const L12 = 'f0e1d2c3-0000-4000-8000-000000000012';
const SARRIA = 'a1b2c3d4-0000-4000-8000-000000000003';

const fgc = {
  agencyId: FGC,
  sourceId: 'fgc:FGC',
  otpFeedId: 'fgc',
  agencyTimezone: 'Europe/Madrid',
};

// 00:20 on 30 Oct 2026 in Barcelona (UTC+1)
const NOW = new Date('2026-10-29T23:20:00Z');

function run(serviceDate: string, departure: string, arrival: string) {
  return {
    serviceDate,
    start: { schedule: { time: { departure } } },
    end: { schedule: { time: { arrival } } },
  };
}

// Left Reina Elisenda at 23:50 on 29 Oct; it runs every day
const pastMidnight = {
  vehicleId: 'fgc:1f2cc3fd0271',
  label: '112',
  lat: 41.3995,
  lon: 2.1192,
  heading: 90,
  speed: 8.5,
  lastUpdated: NOW.getTime() / 1000 - 30,
  stopRelationship: {
    status: VehicleStopStatus.STOPPED_AT,
    stop: { gtfsId: 'fgc:SR' },
  },
  trip: {
    gtfsId: 'fgc:6c4bdae3|622dc5e2',
    directionId: null,
    route: { gtfsId: 'fgc:L12' },
    yesterday: run(
      '2026-10-29',
      '2026-10-29T23:50:00+01:00',
      '2026-10-30T00:40:00+01:00',
    ),
    today: run(
      '2026-10-30',
      '2026-10-30T23:50:00+01:00',
      '2026-10-31T00:40:00+01:00',
    ),
  },
};

// Waits for its 00:30 departure; it does not run on 29 Oct
const beforeDeparture = {
  ...pastMidnight,
  vehicleId: 'fgc:2a3b',
  label: null,
  stopRelationship: null,
  trip: {
    gtfsId: 'fgc:7d5e|733e',
    directionId: '1',
    route: { gtfsId: 'fgc:L12' },
    yesterday: null,
    today: run(
      '2026-10-30',
      '2026-10-30T00:30:00+01:00',
      '2026-10-30T01:00:00+01:00',
    ),
  },
};

const withoutTrip = {
  ...pastMidnight,
  vehicleId: 'fgc:113',
  label: '',
  stopRelationship: null,
  trip: null,
};

describe('VehiclesService', () => {
  let service: VehiclesService;
  const agenciesRepo = { find: jest.fn() };
  const routesRepo = { find: jest.fn() };
  const stopsRepo = { find: jest.fn() };
  const findOneOrFail = jest.fn();
  const graphql = jest.fn();
  const findTrams = jest.fn();

  beforeEach(async () => {
    jest.resetAllMocks();
    findTrams.mockResolvedValue([]);
    agenciesRepo.find.mockResolvedValue([fgc]);
    findOneOrFail.mockResolvedValue(fgc);
    routesRepo.find.mockResolvedValue([{ routeId: L12, sourceId: 'L12' }]);
    stopsRepo.find.mockResolvedValue([{ stopId: SARRIA, sourceId: 'SR' }]);
    graphql.mockResolvedValue({
      routes: [
        {
          agency: { gtfsId: 'fgc:FGC' },
          patterns: [
            { vehiclePositions: [pastMidnight, beforeDeparture] },
            { vehiclePositions: [withoutTrip] },
          ],
        },
        // An OTP agency that is not in our database
        {
          agency: { gtfsId: 'fgc:OTHER' },
          patterns: [{ vehiclePositions: [pastMidnight] }],
        },
      ],
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        VehiclesService,
        { provide: getRepositoryToken(Agency), useValue: agenciesRepo },
        { provide: getRepositoryToken(Route), useValue: routesRepo },
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        { provide: OtpService, useValue: { graphql } },
        { provide: ProvidersService, useValue: { findOneOrFail } },
        {
          provide: TramVehiclesService,
          useValue: { findByAgency: findTrams },
        },
      ],
    }).compile();

    service = moduleRef.get(VehiclesService);
    jest.useFakeTimers({ now: NOW });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('findAll', () => {
    it('returns the live vehicles keyed by agencyId, with their trip', async () => {
      const vehicles = await service.findAll();

      expect(graphql).toHaveBeenCalledWith(expect.any(String), {
        feeds: ['fgc'],
        yesterday: '2026-10-29',
        today: '2026-10-30',
      });
      expect(routesRepo.find).toHaveBeenCalledWith({
        select: { routeId: true, sourceId: true },
        where: { agencyId: FGC, sourceId: In(['L12', 'L12']) },
      });
      expect(Object.keys(vehicles)).toEqual([FGC]);
      expect(vehicles[FGC]).toHaveLength(3);
      expect(vehicles[FGC][0]).toEqual({
        vehicleId: '1f2cc3fd0271',
        agencyId: FGC,
        label: '112',
        tripId: null,
        tripSourceId: '6c4bdae3|622dc5e2',
        routeId: L12,
        journeyId: encodeJourneyId('6c4bdae3|622dc5e2', '2026-10-29'),
        directionId: null,
        position: { type: 'Point', coordinates: [2.1192, 41.3995] },
        bearing: 90,
        speed: 8.5,
        currentStopId: SARRIA,
        currentStatus: VehicleStopStatus.STOPPED_AT,
        estimated: false,
        updatedAt: new Date('2026-10-29T23:19:30Z'),
      });
    });

    it('adds the trams, whose positions OTP does not have', async () => {
      const TBX = '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e02';
      const trambaix = { ...fgc, agencyId: TBX, sourceId: 'tbx:1' };
      const tram = { vehicleId: 'LT12', agencyId: TBX, estimated: true };
      agenciesRepo.find.mockResolvedValue([fgc, trambaix]);
      findTrams.mockImplementation((agency: { agencyId: string }) =>
        Promise.resolve(agency.agencyId === TBX ? [tram] : []),
      );

      const vehicles = await service.findAll();

      expect(vehicles[TBX]).toEqual([tram]);
      expect(vehicles[FGC]).toHaveLength(3);
    });

    it('takes the service date of the run closest to now', async () => {
      const vehicles = await service.findAll();

      // Still on the run of the day before, past midnight
      expect(vehicles[FGC][0].journeyId).toBe(
        encodeJourneyId('6c4bdae3|622dc5e2', '2026-10-29'),
      );
      // Its only run is today, even if it has not left yet
      expect(vehicles[FGC][1]).toEqual(
        expect.objectContaining({
          tripSourceId: '7d5e|733e',
          journeyId: encodeJourneyId('7d5e|733e', '2026-10-30'),
          directionId: true,
          currentStopId: null,
          currentStatus: null,
        }),
      );
    });

    it('leaves the trip fields empty for a vehicle without a trip', async () => {
      const vehicles = await service.findAll();

      expect(vehicles[FGC][2]).toEqual(
        expect.objectContaining({
          vehicleId: '113',
          label: null,
          tripId: null,
          tripSourceId: null,
          routeId: null,
          journeyId: null,
          directionId: null,
        }),
      );
    });
  });

  describe('findByAgency', () => {
    it('does not ask OTP for an agency that is not in it', async () => {
      findOneOrFail.mockResolvedValue({ ...fgc, otpFeedId: null });

      await expect(service.findByAgency(FGC)).resolves.toEqual([]);
      expect(graphql).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('returns the vehicle by its id in the feed', async () => {
      await expect(service.findOne(FGC, '2a3b')).resolves.toEqual(
        expect.objectContaining({ vehicleId: '2a3b' }),
      );
    });

    it('throws NotFoundException when the vehicle is not live', async () => {
      await expect(service.findOne(FGC, '999')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
