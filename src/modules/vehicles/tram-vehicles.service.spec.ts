import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { encodeJourneyId } from '../../common/helpers/journey-id.helper';
import type { Agency } from '../../database/entities/gtfs/agency.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { OtpService } from '../otp/otp.service';
import { VehicleStopStatus } from '../realtime/enums/vehicle-stop-status.enum';
import { TramRealtimeService } from '../tram-realtime/tram-realtime.service';
import { TramVehiclesService } from './tram-vehicles.service';

const TBX = '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e02';
const T1 = 'f0e1d2c3-0000-4000-8000-000000000001';
const MARIA_CRISTINA = 'a1b2c3d4-0000-4000-8000-000000000003';

const trambaix = { agencyId: TBX, otpFeedId: 'tbx' } as Agency;
const NOW = new Date('2026-12-15T20:00:00Z');
const seconds = NOW.getTime() / 1000;

// Left stop 1001 a minute ago and gets to 1003 in another one
const tram = {
  id: 'LT12',
  tripUpdate: {
    trip: { tripId: '2555_0054', routeId: '1', startDate: '20261215' },
    stopTimeUpdate: [
      { stopId: '1001', departure: { time: seconds - 60 } },
      { stopId: '1003', arrival: { time: seconds + 60 } },
    ],
  },
};

describe('TramVehiclesService', () => {
  let service: TramVehiclesService;
  const routesRepo = { find: jest.fn() };
  const stopsRepo = { find: jest.fn() };
  const graphql = jest.fn();
  const getFeed = jest.fn();

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    getFeed.mockReturnValue({ entity: [tram] });
    routesRepo.find.mockResolvedValue([{ routeId: T1, sourceId: '1' }]);
    stopsRepo.find.mockResolvedValue([
      { stopId: MARIA_CRISTINA, sourceId: '1003' },
    ]);
    graphql.mockResolvedValue({
      routes: [
        {
          patterns: [
            {
              stops: [
                { gtfsId: 'tbx:1001', lat: 41, lon: 2 },
                { gtfsId: 'tbx:1003', lat: 41.01, lon: 2 },
              ],
              patternGeometry: null,
            },
          ],
        },
      ],
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        TramVehiclesService,
        { provide: getRepositoryToken(Route), useValue: routesRepo },
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        { provide: OtpService, useValue: { graphql } },
        { provide: TramRealtimeService, useValue: { getFeed } },
      ],
    }).compile();

    service = moduleRef.get(TramVehiclesService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('places each tram between its stops, marked as estimated', async () => {
    const vehicles = await service.findByAgency(trambaix, NOW);

    expect(getFeed).toHaveBeenCalledWith('tbx', 'trip-updates');
    expect(vehicles).toEqual([
      {
        vehicleId: 'LT12',
        agencyId: TBX,
        label: null,
        tripId: null,
        tripSourceId: '2555_0054',
        routeId: T1,
        // The one of its departures, so that the app can link them
        journeyId: encodeJourneyId('2555_0054', '2026-12-15'),
        directionId: null,
        position: {
          type: 'Point',
          coordinates: [2, expect.closeTo(41.005, 6)],
        },
        bearing: 0,
        speed: null,
        currentStopId: MARIA_CRISTINA,
        currentStatus: VehicleStopStatus.IN_TRANSIT_TO,
        estimated: true,
        updatedAt: NOW,
      },
    ]);
  });

  it('asks OTP for the tracks only once', async () => {
    await service.findByAgency(trambaix, NOW);
    await service.findByAgency(trambaix, NOW);

    expect(graphql).toHaveBeenCalledTimes(1);
  });

  it('does nothing for the other operators or with an empty feed', async () => {
    const fgc = { agencyId: TBX, otpFeedId: 'fgc' } as Agency;
    await expect(service.findByAgency(fgc, NOW)).resolves.toEqual([]);
    expect(getFeed).not.toHaveBeenCalled();

    getFeed.mockReturnValue({ entity: [] });
    await expect(service.findByAgency(trambaix, NOW)).resolves.toEqual([]);
    expect(graphql).not.toHaveBeenCalled();
  });

  it('returns no trams if OTP fails, and asks again the next time', async () => {
    graphql.mockRejectedValueOnce(new Error('OTP is down'));

    await expect(service.findByAgency(trambaix, NOW)).resolves.toEqual([]);
    await expect(service.findByAgency(trambaix, NOW)).resolves.toHaveLength(1);
  });
});
