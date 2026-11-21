import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { StopTime } from '../../database/entities/gtfs/stop-time.entity';
import { Trip } from '../../database/entities/gtfs/trip.entity';
import { Location } from '../../database/entities/location/location.entity';
import { PersonalizedRoute } from '../../database/entities/route/personalized-route.entity';
import { Stretch } from '../../database/entities/route/stretch.entity';
import { FavouriteRoute } from '../../database/entities/user/favourite-route.entity';
import { TimePreference, TStretchMode } from '../../database/enums';
import type { CreateFavouriteRouteDto } from './dto/create-favourite-route.dto';
import type { OtpLegDto } from './dto/otp-itinerary.dto';
import { Weekday } from './enums/weekday.enum';
import { FavouriteRoutesService } from './favourite-routes.service';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';
const FAVOURITE = 'f0000000-0000-4000-8000-000000000001';
const ROUTE = 'e0000000-0000-4000-8000-000000000001';
const TRIP = 'd0000000-0000-4000-8000-000000000001';
const CATALUNYA = 'a1b2c3d4-0000-4000-8000-000000000001';
const SANT_CUGAT = 'a1b2c3d4-0000-4000-8000-000000000002';
const BICING_1 = 'b1b2c3d4-0000-4000-8000-000000000001';
const HOME_POINT = 'c0000000-0000-4000-8000-000000000001';

const point = (lon: number, lat: number) => ({
  type: 'Point' as const,
  coordinates: [lon, lat] as [number, number],
});

const catalunya = {
  locationId: CATALUNYA,
  stopName: 'Catalunya',
  location: { locationId: CATALUNYA, geom: point(2.1689, 41.3866) },
} as unknown as Stop;
const santCugat = {
  locationId: SANT_CUGAT,
  stopName: 'Sant Cugat',
  location: { locationId: SANT_CUGAT, geom: point(2.0866, 41.4721) },
} as unknown as Stop;
const bicing1 = { locationId: BICING_1 } as DockingStation;

const at = (minutes: number) => Date.UTC(2026, 10, 23, 7, minutes);

const walkToStation = {
  mode: 'WALK',
  startTime: at(0),
  endTime: at(5),
  from: { lat: 41.3851, lon: 2.1734 },
  to: { lat: 41.3866, lon: 2.1689, stop: { gtfsId: 'fgc:PC' } },
} satisfies OtpLegDto;
const train = {
  mode: 'RAIL',
  startTime: at(5),
  endTime: at(25),
  from: { lat: 41.3866, lon: 2.1689, stop: { gtfsId: 'fgc:PC' } },
  to: { lat: 41.4721, lon: 2.0866, stop: { gtfsId: 'fgc:SC' } },
  trip: { gtfsId: 'fgc:S1-0815' },
} satisfies OtpLegDto;
const walkToWork = {
  mode: 'WALK',
  startTime: at(25),
  endTime: at(27),
  from: { lat: 41.4721, lon: 2.0866, stop: { gtfsId: 'fgc:SC' } },
  to: { lat: 41.4735, lon: 2.0871 },
} satisfies OtpLegDto;

const dto = {
  name: 'Casa → Feina',
  itinerary: { legs: [walkToStation, train, walkToWork] },
  weekdays: [Weekday.MONDAY, Weekday.FRIDAY],
  targetTime: '08:30',
  timePreference: TimePreference.ARRIVE_BY,
} satisfies CreateFavouriteRouteDto;

const saved = {
  favouriteRouteId: FAVOURITE,
  userId: USER,
  personalizedRouteId: ROUTE,
  name: 'Casa → Feina',
  monday: true,
  tuesday: false,
  wednesday: false,
  thursday: false,
  friday: true,
  saturday: false,
  sunday: false,
  targetTime: '08:30:00',
  timePreference: TimePreference.ARRIVE_BY,
  personalizedRoute: {
    personalizedRouteId: ROUTE,
    startTime: '08:00:00',
    endTime: '08:25:00',
    medianOffset: 0,
    stretches: [
      {
        sequence: 0,
        mode: TStretchMode.WALK,
        startTime: '08:00:00',
        endTime: '08:05:00',
        medianTime: 300,
        fiability: 1,
        fromLocationId: HOME_POINT,
        toLocationId: CATALUNYA,
        fromLocation: { locationId: HOME_POINT, geom: point(2.1734, 41.3851) },
        toLocation: catalunya.location,
        tripId: null,
        fromStopTime: null,
        toStopTime: null,
      },
      {
        sequence: 1,
        mode: TStretchMode.PUBLIC_TRANSPORT,
        startTime: '08:05:00',
        endTime: '08:25:00',
        medianTime: 1200,
        fiability: 1,
        fromLocationId: null,
        toLocationId: null,
        fromLocation: null,
        toLocation: null,
        tripId: TRIP,
        fromStopTime: { stop: catalunya },
        toStopTime: { stop: santCugat },
      },
    ],
  },
};

const savedResponse = {
  favouriteRouteId: FAVOURITE,
  personalizedRouteId: ROUTE,
  name: 'Casa → Feina',
  weekdays: [Weekday.MONDAY, Weekday.FRIDAY],
  targetTime: '08:30',
  timePreference: TimePreference.ARRIVE_BY,
  route: {
    startTime: '08:00:00',
    endTime: '08:25:00',
    medianOffset: 0,
    stretches: [
      {
        sequence: 0,
        mode: TStretchMode.WALK,
        startTime: '08:00:00',
        endTime: '08:05:00',
        medianTime: 300,
        fiability: 1,
        from: {
          locationId: HOME_POINT,
          name: null,
          geom: point(2.1734, 41.3851),
        },
        to: { locationId: CATALUNYA, name: null, geom: point(2.1689, 41.3866) },
        tripId: null,
      },
      {
        sequence: 1,
        mode: TStretchMode.PUBLIC_TRANSPORT,
        startTime: '08:05:00',
        endTime: '08:25:00',
        medianTime: 1200,
        fiability: 1,
        from: {
          locationId: CATALUNYA,
          name: 'Catalunya',
          geom: point(2.1689, 41.3866),
        },
        to: {
          locationId: SANT_CUGAT,
          name: 'Sant Cugat',
          geom: point(2.0866, 41.4721),
        },
        tripId: TRIP,
      },
    ],
  },
};

describe('FavouriteRoutesService', () => {
  let service: FavouriteRoutesService;
  let newPoints: number;
  const favouritesRepo = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    save: jest.fn(),
  };
  const tripsRepo = { findOne: jest.fn() };
  const stopsRepo = { findOne: jest.fn() };
  const dockingStationsRepo = { findOne: jest.fn() };
  const stopTimesRepo = { find: jest.fn() };
  const manager = {
    create: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
    query: jest.fn(),
  };
  const dataSource = { transaction: jest.fn() };

  function givenRows(
    repo: { findOne: jest.Mock },
    rows: Record<string, unknown>,
  ) {
    repo.findOne.mockImplementation(
      ({ where }: { where: { sourceId: string } }) =>
        Promise.resolve(rows[where.sourceId] ?? null),
    );
  }

  const savedStretches = () =>
    manager.create.mock.calls
      .filter(([entity]) => entity === Stretch)
      .map(([, fields]) => fields as Partial<Stretch>);

  beforeEach(async () => {
    jest.resetAllMocks();
    newPoints = 0;
    dataSource.transaction.mockImplementation(
      (work: (m: typeof manager) => unknown) => work(manager),
    );
    manager.create.mockImplementation(
      (entity: unknown, fields: Record<string, unknown>) => {
        if (entity === PersonalizedRoute) {
          return { personalizedRouteId: ROUTE, ...fields };
        }
        if (entity === FavouriteRoute) {
          return { favouriteRouteId: FAVOURITE, ...fields };
        }
        if (entity === Location) {
          newPoints += 1;
          return { locationId: `new-point-${newPoints}`, ...fields };
        }
        return { ...fields };
      },
    );
    manager.save.mockImplementation((row: unknown) => Promise.resolve(row));
    favouritesRepo.findOne.mockResolvedValue(saved);
    givenRows(tripsRepo, { 'S1-0815': { tripId: TRIP } });
    givenRows(stopsRepo, { PC: catalunya, SC: santCugat });
    givenRows(dockingStationsRepo, { '1': bicing1 });
    stopTimesRepo.find.mockResolvedValue([
      { tripId: TRIP, stopSequence: 3, stopId: CATALUNYA },
      { tripId: TRIP, stopSequence: 9, stopId: SANT_CUGAT },
    ]);

    const moduleRef = await Test.createTestingModule({
      providers: [
        FavouriteRoutesService,
        { provide: DataSource, useValue: dataSource },
        {
          provide: getRepositoryToken(FavouriteRoute),
          useValue: favouritesRepo,
        },
        { provide: getRepositoryToken(Trip), useValue: tripsRepo },
        { provide: getRepositoryToken(StopTime), useValue: stopTimesRepo },
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        {
          provide: getRepositoryToken(DockingStation),
          useValue: dockingStationsRepo,
        },
      ],
    }).compile();

    service = moduleRef.get(FavouriteRoutesService);
  });

  describe('findAll', () => {
    it("returns the user's routes by name, with stretches in order", async () => {
      favouritesRepo.find.mockResolvedValue([saved]);

      await expect(service.findAll(USER)).resolves.toEqual([savedResponse]);
      expect(favouritesRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: USER },
          order: {
            name: 'ASC',
            personalizedRoute: { stretches: { sequence: 'ASC' } },
          },
        }),
      );
    });

    it('returns an empty list', async () => {
      favouritesRepo.find.mockResolvedValue([]);

      await expect(service.findAll(USER)).resolves.toEqual([]);
    });
  });

  describe('create', () => {
    it('saves the route, its stretches and the favourite', async () => {
      await expect(service.create(USER, dto)).resolves.toEqual(savedResponse);

      expect(manager.create).toHaveBeenCalledWith(PersonalizedRoute, {
        startTime: '08:00:00',
        endTime: '08:27:00',
        medianOffset: 0,
      });
      const common = { personalizedRouteId: ROUTE, fiability: 1 };
      expect(savedStretches()).toEqual([
        {
          ...common,
          sequence: 0,
          mode: TStretchMode.WALK,
          startTime: '08:00:00',
          endTime: '08:05:00',
          medianTime: 300,
          fromLocationId: 'new-point-1',
          toLocationId: CATALUNYA,
          tripId: null,
          fromStopSequence: null,
          toStopSequence: null,
        },
        {
          ...common,
          sequence: 1,
          mode: TStretchMode.PUBLIC_TRANSPORT,
          startTime: '08:05:00',
          endTime: '08:25:00',
          medianTime: 1200,
          fromLocationId: null,
          toLocationId: null,
          tripId: TRIP,
          fromStopSequence: 3,
          toStopSequence: 9,
        },
        {
          ...common,
          sequence: 2,
          mode: TStretchMode.WALK,
          startTime: '08:25:00',
          endTime: '08:27:00',
          medianTime: 120,
          fromLocationId: SANT_CUGAT,
          toLocationId: 'new-point-2',
          tripId: null,
          fromStopSequence: null,
          toStopSequence: null,
        },
      ]);
      expect(manager.create).toHaveBeenCalledWith(FavouriteRoute, {
        userId: USER,
        personalizedRouteId: ROUTE,
        name: 'Casa → Feina',
        monday: true,
        tuesday: false,
        wednesday: false,
        thursday: false,
        friday: true,
        saturday: false,
        sunday: false,
        targetTime: '08:30',
        timePreference: TimePreference.ARRIVE_BY,
      });
      expect(favouritesRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: USER, favouriteRouteId: FAVOURITE },
        }),
      );
    });

    it('adds a location only for points that are not stops', async () => {
      await service.create(USER, dto);

      expect(manager.create).toHaveBeenCalledWith(Location, {
        geom: point(2.1734, 41.3851),
      });
      expect(manager.create).toHaveBeenCalledWith(Location, {
        geom: point(2.0871, 41.4735),
      });
      expect(newPoints).toBe(2);
    });

    it('looks rows up by OTP feed and source id', async () => {
      await service.create(USER, dto);

      expect(tripsRepo.findOne).toHaveBeenCalledWith({
        where: { sourceId: 'S1-0815', agency: { otpFeedId: 'fgc' } },
      });
      expect(stopTimesRepo.find).toHaveBeenCalledWith({
        where: { tripId: TRIP, stopId: In([CATALUNYA, SANT_CUGAT]) },
        order: { stopSequence: 'ASC' },
      });
    });

    it('uses the location of a bike sharing station', async () => {
      await service.create(USER, {
        ...dto,
        itinerary: {
          legs: [
            {
              mode: 'BICYCLE',
              startTime: at(0),
              endTime: at(10),
              from: {
                lat: 41.3979,
                lon: 2.1805,
                vehicleRentalStation: { stationId: 'bicing:1' },
              },
              to: { lat: 41.3866, lon: 2.1689, stop: { gtfsId: 'fgc:PC' } },
            },
          ],
        },
      });

      expect(savedStretches()[0]).toMatchObject({
        mode: TStretchMode.BIKE,
        fromLocationId: BICING_1,
        toLocationId: CATALUNYA,
      });
      expect(newPoints).toBe(0);
    });

    it('keeps the point of a walking place whose stop is unknown', async () => {
      await service.create(USER, {
        ...dto,
        itinerary: {
          legs: [
            {
              ...walkToStation,
              to: { lat: 41.39, lon: 2.17, stop: { gtfsId: 'tmb:999' } },
            },
          ],
        },
      });

      expect(savedStretches()[0]).toMatchObject({
        toLocationId: 'new-point-2',
      });
    });

    it('boards at the first pass of a circular line', async () => {
      stopTimesRepo.find.mockResolvedValue([
        { stopSequence: 1, stopId: SANT_CUGAT },
        { stopSequence: 2, stopId: CATALUNYA },
        { stopSequence: 5, stopId: SANT_CUGAT },
        { stopSequence: 8, stopId: CATALUNYA },
      ]);

      await service.create(USER, { ...dto, itinerary: { legs: [train] } });

      expect(savedStretches()[0]).toMatchObject({
        fromStopSequence: 2,
        toStopSequence: 5,
      });
    });

    it.each([
      ['trip', { trip: undefined }],
      ['from stop', { from: { lat: 41.38, lon: 2.16 } }],
      ['to stop', { to: { lat: 41.47, lon: 2.08 } }],
    ])('answers 400 to a public transport leg without %s', async (_, leg) => {
      await expect(
        service.create(USER, {
          ...dto,
          itinerary: { legs: [{ ...train, ...leg }] },
        }),
      ).rejects.toThrow(BadRequestException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('answers 400 to legs out of order', async () => {
      await expect(
        service.create(USER, {
          ...dto,
          itinerary: { legs: [train, walkToStation] },
        }),
      ).rejects.toThrow('Leg 1 starts before leg 0 ends');
      await expect(
        service.create(USER, {
          ...dto,
          itinerary: {
            legs: [{ ...walkToStation, endTime: walkToStation.startTime - 1 }],
          },
        }),
      ).rejects.toThrow('Leg 0 ends before it starts');
    });

    it.each([
      ['trip', { trip: { gtfsId: 'fgc:unknown' } }, 'Trip fgc:unknown'],
      [
        'stop',
        { to: { lat: 41.47, lon: 2.08, stop: { gtfsId: 'fgc:XX' } } },
        'Stop fgc:XX',
      ],
    ])('answers 404 to an unknown %s', async (_, leg, message) => {
      await expect(
        service.create(USER, {
          ...dto,
          itinerary: { legs: [{ ...train, ...leg }] },
        }),
      ).rejects.toThrow(new NotFoundException(`${message} not found`));
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('answers 404 if the trip does not go between the stops', async () => {
      stopTimesRepo.find.mockResolvedValue([
        { stopSequence: 3, stopId: SANT_CUGAT },
        { stopSequence: 9, stopId: CATALUNYA },
      ]);

      await expect(
        service.create(USER, { ...dto, itinerary: { legs: [train] } }),
      ).rejects.toThrow(NotFoundException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('changes only the fields sent', async () => {
      const row = { ...saved, personalizedRoute: undefined };
      favouritesRepo.findOneBy.mockResolvedValue(row);

      await expect(
        service.update(USER, FAVOURITE, {
          name: 'Feina',
          weekdays: [Weekday.SATURDAY],
        }),
      ).resolves.toEqual(savedResponse);
      expect(favouritesRepo.findOneBy).toHaveBeenCalledWith({
        userId: USER,
        favouriteRouteId: FAVOURITE,
      });
      expect(favouritesRepo.save).toHaveBeenCalledWith({
        ...row,
        name: 'Feina',
        monday: false,
        friday: false,
        saturday: true,
      });
    });

    it('changes the time and the preference', async () => {
      favouritesRepo.findOneBy.mockResolvedValue({ ...saved });

      await service.update(USER, FAVOURITE, {
        targetTime: '18:00',
        timePreference: TimePreference.DEPART_AT,
      });
      expect(favouritesRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Casa → Feina',
          monday: true,
          targetTime: '18:00',
          timePreference: TimePreference.DEPART_AT,
        }),
      );
    });

    it('answers 404 if it is not a route of the user', async () => {
      favouritesRepo.findOneBy.mockResolvedValue(null);

      await expect(
        service.update(USER, FAVOURITE, { name: 'Feina' }),
      ).rejects.toThrow(NotFoundException);
      expect(favouritesRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('deletes the route and the points nothing else uses', async () => {
      await expect(service.remove(USER, FAVOURITE)).resolves.toBeUndefined();

      expect(manager.delete).toHaveBeenCalledWith(PersonalizedRoute, {
        personalizedRouteId: ROUTE,
      });
      expect(manager.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM locations'),
        [[HOME_POINT, CATALUNYA]],
      );
    });

    it('skips the points query for a route with only public transport', async () => {
      favouritesRepo.findOne.mockResolvedValue({
        ...saved,
        personalizedRoute: {
          ...saved.personalizedRoute,
          stretches: [saved.personalizedRoute.stretches[1]],
        },
      });

      await service.remove(USER, FAVOURITE);
      expect(manager.delete).toHaveBeenCalled();
      expect(manager.query).not.toHaveBeenCalled();
    });

    it('answers 404 if it is not a route of the user', async () => {
      favouritesRepo.findOne.mockResolvedValue(null);

      await expect(service.remove(USER, FAVOURITE)).rejects.toThrow(
        NotFoundException,
      );
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });
  });
});
