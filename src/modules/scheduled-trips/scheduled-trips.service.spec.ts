import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { FavouriteRoute } from '../../database/entities/user/favourite-route.entity';
import { ScheduledTrip } from '../../database/entities/user/scheduled-trip.entity';
import { TimePreference, TRecurrence } from '../../database/enums';
import { Weekday } from '../favourite-routes/enums/weekday.enum';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
import type { CreateScheduledTripDto } from './dto/create-scheduled-trip.dto';
import { ScheduledTripsService } from './scheduled-trips.service';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';
const TRIP = 'f0000000-0000-4000-8000-000000000001';
const ROUTE = 'f0000000-0000-4000-8000-000000000002';

const weekly = {
  name: 'Feina',
  origin: { name: 'Plaça Catalunya', lat: 41.387, lon: 2.17 },
  destination: { name: 'Campus Nord' },
  timeMode: TimePreference.ARRIVE_BY,
  time: '09:00',
  startDate: '2026-12-14',
  recurrence: TRecurrence.WEEKLY,
  weekdays: [Weekday.WEDNESDAY, Weekday.MONDAY],
  alertMinutesBefore: 10,
  durationMinutes: 35,
} satisfies CreateScheduledTripDto;

const stored = (): ScheduledTrip =>
  ({
    scheduledTripId: TRIP,
    userId: USER,
    favouriteRouteId: ROUTE,
    name: 'Feina',
    originName: 'Plaça Catalunya',
    originLat: 41.387,
    originLon: 2.17,
    destinationName: 'Campus Nord',
    destinationLat: null,
    destinationLon: null,
    timeMode: TimePreference.ARRIVE_BY,
    time: '09:00:00',
    startDate: '2026-12-14',
    recurrence: TRecurrence.WEEKLY,
    monday: true,
    tuesday: false,
    wednesday: true,
    thursday: false,
    friday: false,
    saturday: false,
    sunday: false,
    alertMinutesBefore: 10,
    durationMinutes: 35,
    syncToGoogle: false,
    googleEventId: null,
  }) as ScheduledTrip;

describe('ScheduledTripsService', () => {
  let service: ScheduledTripsService;
  const manager = { findOne: jest.fn(), save: jest.fn() };
  const tripsRepo = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
    manager: { transaction: jest.fn() },
  };
  const favouriteRoutesRepo = { existsBy: jest.fn() };
  const googleCalendar = { sync: jest.fn(), removeEvent: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    tripsRepo.create.mockImplementation((fields: object) => ({ ...fields }));
    tripsRepo.save.mockImplementation((trip: object) =>
      Promise.resolve({ ...trip, scheduledTripId: TRIP }),
    );
    tripsRepo.manager.transaction.mockImplementation(
      (run: (m: typeof manager) => unknown) => run(manager),
    );
    manager.findOne.mockResolvedValue(stored());
    manager.save.mockImplementation((trip: object) => Promise.resolve(trip));
    favouriteRoutesRepo.existsBy.mockResolvedValue(true);

    const moduleRef = await Test.createTestingModule({
      providers: [
        ScheduledTripsService,
        { provide: getRepositoryToken(ScheduledTrip), useValue: tripsRepo },
        {
          provide: getRepositoryToken(FavouriteRoute),
          useValue: favouriteRoutesRepo,
        },
        { provide: GoogleCalendarService, useValue: googleCalendar },
      ],
    }).compile();
    service = moduleRef.get(ScheduledTripsService);
  });

  it('lists the trips of the user as the app reads them', async () => {
    tripsRepo.find.mockResolvedValue([stored()]);

    await expect(service.findAll(USER)).resolves.toEqual([
      {
        id: TRIP,
        name: 'Feina',
        origin: { name: 'Plaça Catalunya', lat: 41.387, lon: 2.17 },
        destination: { name: 'Campus Nord', lat: null, lon: null },
        timeMode: 'ARRIVE_BY',
        time: '09:00',
        startDate: '2026-12-14',
        recurrence: 'WEEKLY',
        weekdays: ['monday', 'wednesday'],
        favouriteRouteId: ROUTE,
        alertMinutesBefore: 10,
        durationMinutes: 35,
        syncToGoogle: false,
        googleEventId: null,
      },
    ]);
    expect(tripsRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER } }),
    );
  });

  it('creates a weekly trip with its days in order', async () => {
    const trip = await service.create(USER, weekly);

    expect(trip.weekdays).toEqual(['monday', 'wednesday']);
    expect(trip.favouriteRouteId).toBeNull();
    expect(tripsRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER, monday: true, tuesday: false }),
    );
    expect(favouriteRoutesRepo.existsBy).not.toHaveBeenCalled();
  });

  it.each([undefined, []])(
    'rejects a weekly trip with weekdays %p',
    async (weekdays) => {
      await expect(
        service.create(USER, { ...weekly, weekdays }),
      ).rejects.toThrow(BadRequestException);
      expect(tripsRepo.save).not.toHaveBeenCalled();
    },
  );

  it('ignores the weekdays of a trip made once', async () => {
    const trip = await service.create(USER, {
      ...weekly,
      recurrence: TRecurrence.ONCE,
    });

    expect(trip.weekdays).toEqual([]);
  });

  it('rejects a saved route that is not of the user', async () => {
    favouriteRoutesRepo.existsBy.mockResolvedValue(false);

    await expect(
      service.create(USER, { ...weekly, favouriteRouteId: ROUTE }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.update(USER, TRIP, { favouriteRouteId: ROUTE }),
    ).rejects.toThrow(NotFoundException);
    expect(favouriteRoutesRepo.existsBy).toHaveBeenCalledWith({
      userId: USER,
      favouriteRouteId: ROUTE,
    });
    expect(tripsRepo.save).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('changes only the fields sent', async () => {
    const trip = await service.update(USER, TRIP, { time: '08:30' });

    expect(trip).toMatchObject({
      name: 'Feina',
      time: '08:30',
      weekdays: ['monday', 'wednesday'],
      alertMinutesBefore: 10,
      favouriteRouteId: ROUTE,
    });
  });

  it('clears the optional fields sent as null', async () => {
    const trip = await service.update(USER, TRIP, {
      alertMinutesBefore: null,
      durationMinutes: null,
      favouriteRouteId: null,
    });

    expect(trip).toMatchObject({
      alertMinutesBefore: null,
      durationMinutes: null,
      favouriteRouteId: null,
    });
  });

  it('replaces a place as a whole', async () => {
    const trip = await service.update(USER, TRIP, { origin: { name: 'Casa' } });

    expect(trip.origin).toEqual({ name: 'Casa', lat: null, lon: null });
  });

  it('drops the weekdays of a trip that stops repeating', async () => {
    const trip = await service.update(USER, TRIP, {
      recurrence: TRecurrence.ONCE,
    });

    expect(trip.weekdays).toEqual([]);
  });

  it('rejects leaving a weekly trip without weekdays', async () => {
    await expect(service.update(USER, TRIP, { weekdays: [] })).rejects.toThrow(
      BadRequestException,
    );
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('answers 404 to a trip that is not of the user', async () => {
    manager.findOne.mockResolvedValue(null);
    tripsRepo.findOneBy.mockResolvedValue(null);

    await expect(service.update(USER, TRIP, {})).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.remove(USER, TRIP)).rejects.toThrow(NotFoundException);
    expect(tripsRepo.findOneBy).toHaveBeenCalledWith({
      userId: USER,
      scheduledTripId: TRIP,
    });
    expect(tripsRepo.delete).not.toHaveBeenCalled();
    expect(googleCalendar.removeEvent).not.toHaveBeenCalled();
  });

  it('copies a trip to Google once it is saved', async () => {
    googleCalendar.sync.mockImplementation((trip: ScheduledTrip) => {
      trip.googleEventId = 'event';
      return Promise.resolve();
    });

    const created = await service.create(USER, {
      ...weekly,
      syncToGoogle: true,
    });
    const updated = await service.update(USER, TRIP, { syncToGoogle: true });

    for (const trip of [created, updated]) {
      expect(trip).toMatchObject({
        syncToGoogle: true,
        googleEventId: 'event',
      });
    }
    expect(googleCalendar.sync).toHaveBeenCalledTimes(2);
    expect(googleCalendar.sync.mock.invocationCallOrder[1]).toBeGreaterThan(
      manager.save.mock.invocationCallOrder[0],
    );
  });

  it('deletes the event of a deleted trip', async () => {
    const trip = stored();
    tripsRepo.findOneBy.mockResolvedValue(trip);

    await service.remove(USER, TRIP);

    expect(tripsRepo.delete).toHaveBeenCalledWith({
      userId: USER,
      scheduledTripId: TRIP,
    });
    expect(googleCalendar.removeEvent).toHaveBeenCalledWith(trip);
  });
});
