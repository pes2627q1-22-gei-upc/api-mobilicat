import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { PersonalizedRoute } from '../../database/entities/route/personalized-route.entity';
import { Stretch } from '../../database/entities/route/stretch.entity';
import { FavouriteRoute } from '../../database/entities/user/favourite-route.entity';
import { TimePreference, TPlace, TStretchMode } from '../../database/enums';
import type { CreateFavouriteRouteDto } from './dto/create-favourite-route.dto';
import type { OtpLegDto } from './dto/otp-itinerary.dto';
import { Weekday } from './enums/weekday.enum';
import { FavouriteRoutesService } from './favourite-routes.service';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';
const FAVOURITE = 'f0000000-0000-4000-8000-000000000001';
const ROUTE = 'e0000000-0000-4000-8000-000000000001';
const TRIP = 'd0000000-0000-4000-8000-000000000001';
const S1 = 'c0000000-0000-4000-8000-000000000001';
const CATALUNYA = 'a1b2c3d4-0000-4000-8000-000000000001';
const SANT_CUGAT = 'a1b2c3d4-0000-4000-8000-000000000002';
const BICING_1 = 'b1b2c3d4-0000-4000-8000-000000000001';

const point = (lon: number, lat: number) => ({
  type: 'Point' as const,
  coordinates: [lon, lat] as [number, number],
});

const catalunya = {
  stopId: CATALUNYA,
  stopName: 'Catalunya',
  geom: point(2.1689, 41.3866),
} as unknown as Stop;
const santCugat = {
  stopId: SANT_CUGAT,
  stopName: 'Sant Cugat',
  geom: point(2.0866, 41.4721),
} as unknown as Stop;
const bicing1 = {
  stationId: BICING_1,
  name: 'Bicing 1',
  geom: point(2.1805, 41.3979),
} as unknown as DockingStation;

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
  // Not needed, and not kept
  trip: { gtfsId: 'fgc:S1-0815' },
  routeId: S1,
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
        fromType: TPlace.LOCATION,
        fromGeom: point(2.1734, 41.3851),
        fromStop: null,
        fromStation: null,
        toType: TPlace.STOP,
        toGeom: point(2.1689, 41.3866),
        toStop: catalunya,
        toStation: null,
        tripId: null,
        routeId: null,
        route: null,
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
        fromType: TPlace.STOP,
        fromGeom: point(2.1689, 41.3866),
        fromStop: catalunya,
        fromStation: null,
        toType: TPlace.STOP,
        toGeom: point(2.0866, 41.4721),
        toStop: santCugat,
        toStation: null,
        tripId: null,
        routeId: S1,
        route: { routeShortName: 'S1', routeLongName: 'Barcelona - Terrassa' },
        fromStopTime: null,
        toStopTime: null,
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
          type: TPlace.LOCATION,
          id: null,
          name: null,
          geom: point(2.1734, 41.3851),
        },
        to: {
          type: TPlace.STOP,
          id: CATALUNYA,
          name: 'Catalunya',
          geom: point(2.1689, 41.3866),
        },
        tripId: null,
        routeId: null,
        lineName: null,
      },
      {
        sequence: 1,
        mode: TStretchMode.PUBLIC_TRANSPORT,
        startTime: '08:05:00',
        endTime: '08:25:00',
        medianTime: 1200,
        fiability: 1,
        from: {
          type: TPlace.STOP,
          id: CATALUNYA,
          name: 'Catalunya',
          geom: point(2.1689, 41.3866),
        },
        to: {
          type: TPlace.STOP,
          id: SANT_CUGAT,
          name: 'Sant Cugat',
          geom: point(2.0866, 41.4721),
        },
        tripId: null,
        routeId: S1,
        lineName: 'S1',
      },
    ],
  },
};

describe('FavouriteRoutesService', () => {
  let service: FavouriteRoutesService;
  const favouritesRepo = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    save: jest.fn(),
  };
  const routesRepo = { findOneBy: jest.fn() };
  const stopsRepo = { findOne: jest.fn(), findOneBy: jest.fn() };
  const dockingStationsRepo = { findOne: jest.fn(), findOneBy: jest.fn() };
  const manager = {
    create: jest.fn(),
    save: jest.fn(),
  };
  const dataSource = {
    transaction: jest.fn(),
    manager: { delete: jest.fn() },
  };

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
        return { ...fields };
      },
    );
    manager.save.mockImplementation((row: unknown) => Promise.resolve(row));
    favouritesRepo.findOne.mockResolvedValue(saved);
    givenRows(stopsRepo, { PC: catalunya, SC: santCugat });
    givenRows(dockingStationsRepo, { '1': bicing1 });
    stopsRepo.findOneBy.mockImplementation(({ stopId }: { stopId: string }) =>
      Promise.resolve(
        [catalunya, santCugat].find((stop) => stop.stopId === stopId) ?? null,
      ),
    );
    dockingStationsRepo.findOneBy.mockImplementation(
      ({ stationId }: { stationId: string }) =>
        Promise.resolve(stationId === BICING_1 ? bicing1 : null),
    );
    routesRepo.findOneBy.mockImplementation(
      ({ routeId }: { routeId: string }) =>
        Promise.resolve(routeId === S1 ? { routeId: S1 } : null),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        FavouriteRoutesService,
        { provide: DataSource, useValue: dataSource },
        {
          provide: getRepositoryToken(FavouriteRoute),
          useValue: favouritesRepo,
        },
        { provide: getRepositoryToken(Route), useValue: routesRepo },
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

    it('still shows a stretch saved with its trip', async () => {
      const [walk, publicTransport] = saved.personalizedRoute.stretches;
      favouritesRepo.find.mockResolvedValue([
        {
          ...saved,
          personalizedRoute: {
            ...saved.personalizedRoute,
            stretches: [
              walk,
              {
                ...publicTransport,
                fromType: null,
                fromGeom: null,
                fromStop: null,
                toType: null,
                toGeom: null,
                toStop: null,
                tripId: TRIP,
                routeId: null,
                route: null,
                fromStopTime: { stop: catalunya },
                toStopTime: { stop: santCugat },
              },
            ],
          },
        },
      ]);

      const [route] = await service.findAll(USER);

      expect(route.route.stretches[1]).toMatchObject({
        from: { type: TPlace.STOP, id: CATALUNYA, name: 'Catalunya' },
        to: { type: TPlace.STOP, id: SANT_CUGAT, name: 'Sant Cugat' },
        tripId: TRIP,
      });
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
          fromType: TPlace.LOCATION,
          fromGeom: point(2.1734, 41.3851),
          fromStopId: null,
          fromStationId: null,
          toType: TPlace.STOP,
          toGeom: point(2.1689, 41.3866),
          toStopId: CATALUNYA,
          toStationId: null,
          routeId: null,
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
          // The line and its stops, without the trip
          fromType: TPlace.STOP,
          fromGeom: point(2.1689, 41.3866),
          fromStopId: CATALUNYA,
          fromStationId: null,
          toType: TPlace.STOP,
          toGeom: point(2.0866, 41.4721),
          toStopId: SANT_CUGAT,
          toStationId: null,
          routeId: S1,
          tripId: null,
          fromStopSequence: null,
          toStopSequence: null,
        },
        {
          ...common,
          sequence: 2,
          mode: TStretchMode.WALK,
          startTime: '08:25:00',
          endTime: '08:27:00',
          medianTime: 120,
          fromType: TPlace.STOP,
          fromGeom: point(2.0866, 41.4721),
          fromStopId: SANT_CUGAT,
          fromStationId: null,
          toType: TPlace.LOCATION,
          toGeom: point(2.0871, 41.4735),
          toStopId: null,
          toStationId: null,
          routeId: null,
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

    it('looks stops up by the feed and source id of the planner', async () => {
      await service.create(USER, dto);

      expect(stopsRepo.findOne).toHaveBeenCalledWith({
        where: { sourceId: 'PC', agency: { otpFeedId: 'fgc' } },
      });
    });

    it('takes our own ids of stops, stations and lines', async () => {
      await service.create(USER, {
        ...dto,
        itinerary: {
          legs: [
            {
              mode: 'BIKE_SHARE',
              startTime: at(0),
              endTime: at(5),
              from: { lat: 41.3979, lon: 2.1805, stationId: BICING_1 },
              to: { lat: 41.3866, lon: 2.1689, stopId: CATALUNYA },
            },
            {
              mode: 'PUBLIC_TRANSPORT',
              startTime: at(5),
              endTime: at(25),
              from: { lat: 41.3866, lon: 2.1689, stopId: CATALUNYA },
              to: { lat: 41.4721, lon: 2.0866, stopId: SANT_CUGAT },
              routeId: S1,
            },
          ],
        },
      });

      expect(stopsRepo.findOne).not.toHaveBeenCalled();
      expect(savedStretches()).toEqual([
        expect.objectContaining({
          mode: TStretchMode.BIKE,
          fromStationId: BICING_1,
          toStopId: CATALUNYA,
        }),
        expect.objectContaining({
          mode: TStretchMode.PUBLIC_TRANSPORT,
          fromStopId: CATALUNYA,
          toStopId: SANT_CUGAT,
          routeId: S1,
          tripId: null,
        }),
      ]);
    });

    it('saves a public transport leg without its line', async () => {
      await service.create(USER, {
        ...dto,
        itinerary: { legs: [{ ...train, routeId: undefined }] },
      });

      expect(savedStretches()[0]).toMatchObject({ routeId: null });
    });

    it('links a bike sharing station, with its own point', async () => {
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
        fromType: TPlace.STATION,
        fromGeom: point(2.1805, 41.3979),
        fromStopId: null,
        fromStationId: BICING_1,
        toType: TPlace.STOP,
        toStopId: CATALUNYA,
      });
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
        toType: TPlace.LOCATION,
        toGeom: point(2.17, 41.39),
        toStopId: null,
      });
    });

    it.each([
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
      ['line', { routeId: TRIP }, `Line ${TRIP}`],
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
    it('deletes the personalized route (and so the favourite)', async () => {
      favouritesRepo.findOneBy.mockResolvedValue(saved);

      await expect(service.remove(USER, FAVOURITE)).resolves.toBeUndefined();

      expect(favouritesRepo.findOneBy).toHaveBeenCalledWith({
        userId: USER,
        favouriteRouteId: FAVOURITE,
      });
      expect(dataSource.manager.delete).toHaveBeenCalledWith(
        PersonalizedRoute,
        { personalizedRouteId: ROUTE },
      );
    });

    it('answers 404 if it is not a route of the user', async () => {
      favouritesRepo.findOneBy.mockResolvedValue(null);

      await expect(service.remove(USER, FAVOURITE)).rejects.toThrow(
        NotFoundException,
      );
      expect(dataSource.manager.delete).not.toHaveBeenCalled();
    });
  });
});
