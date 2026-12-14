import {
  BadRequestException,
  ForbiddenException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { GoogleCalendarLink } from '../../database/entities/user/google-calendar-link.entity';
import { ScheduledTrip } from '../../database/entities/user/scheduled-trip.entity';
import { TimePreference, TPlatform, TRecurrence } from '../../database/enums';
import {
  CALENDAR_SCOPE,
  GoogleApiError,
  GoogleCalendarClient,
} from './google-calendar.client';
import { GoogleCalendarService } from './google-calendar.service';
import { TokenCipher } from './helpers/token-cipher.helper';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';
const TRIP = 'f0000000-0000-4000-8000-000000000001';
const EVENT = 'f0000000000040008000000000000001';
const KEY = 'ab'.repeat(32);
const CODE = { code: 'code', platform: TPlatform.ANDROID };

const trip = (changes: Partial<ScheduledTrip> = {}): ScheduledTrip =>
  ({
    scheduledTripId: TRIP,
    userId: USER,
    name: 'Metge',
    originName: 'Casa',
    destinationName: 'CAP',
    timeMode: TimePreference.DEPART_AT,
    time: '10:00:00',
    startDate: '2026-12-14',
    recurrence: TRecurrence.ONCE,
    durationMinutes: null,
    syncToGoogle: true,
    googleEventId: null,
    ...changes,
  }) as ScheduledTrip;

const link = () => ({
  userId: USER,
  refreshToken: new TokenCipher(KEY).encrypt('refresh', USER),
  account: 'marta@gmail.com',
  connectedAt: new Date(),
});

const grant = {
  accessToken: 'access',
  refreshToken: 'refresh',
  scopes: ['openid', CALENDAR_SCOPE],
  account: 'marta@gmail.com',
};

describe('GoogleCalendarService', () => {
  const google = {
    isConfigured: jest.fn(),
    exchangeCode: jest.fn(),
    refresh: jest.fn(),
    revoke: jest.fn(),
    saveEvent: jest.fn(),
    deleteEvent: jest.fn(),
  };
  const linksRepo = {
    findOneBy: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const tripsRepo = { findBy: jest.fn(), update: jest.fn() };
  let service: GoogleCalendarService;

  const serviceWith = async (key: string) => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        GoogleCalendarService,
        { provide: ConfigService, useValue: { get: () => key } },
        { provide: GoogleCalendarClient, useValue: google },
        {
          provide: getRepositoryToken(GoogleCalendarLink),
          useValue: linksRepo,
        },
        { provide: getRepositoryToken(ScheduledTrip), useValue: tripsRepo },
      ],
    }).compile();
    return moduleRef.get(GoogleCalendarService);
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    google.isConfigured.mockReturnValue(true);
    google.exchangeCode.mockResolvedValue(grant);
    google.refresh.mockResolvedValue('access');
    linksRepo.findOneBy.mockResolvedValue(link());
    tripsRepo.findBy.mockResolvedValue([]);
    service = await serviceWith(KEY);
  });

  it('stays off without the key or the credentials', async () => {
    const withoutKey = await serviceWith('');
    google.isConfigured.mockReturnValue(false);
    const withoutCredentials = await serviceWith(KEY);

    for (const off of [withoutKey, withoutCredentials]) {
      await expect(off.status(USER)).resolves.toEqual({
        available: false,
        connected: false,
        account: null,
      });
      await expect(off.connect(USER, CODE)).rejects.toThrow(
        ServiceUnavailableException,
      );
      await off.sync(trip());
    }
    expect(google.refresh).not.toHaveBeenCalled();
  });

  it('tells whether the user is connected', async () => {
    await expect(service.status(USER)).resolves.toEqual({
      available: true,
      connected: true,
      account: 'marta@gmail.com',
    });

    linksRepo.findOneBy.mockResolvedValue(null);
    await expect(service.status(USER)).resolves.toEqual({
      available: true,
      connected: false,
      account: null,
    });
  });

  describe('connect', () => {
    it('keeps the token encrypted and copies the waiting trips', async () => {
      const off = trip({ syncToGoogle: false, googleEventId: 'old' });
      tripsRepo.findBy.mockResolvedValue([trip(), off]);

      await expect(service.connect(USER, CODE)).resolves.toMatchObject({
        connected: true,
      });

      const [saved] = linksRepo.save.mock.calls[0] as [GoogleCalendarLink];
      expect(saved).toMatchObject({ userId: USER, account: 'marta@gmail.com' });
      expect(saved.refreshToken.includes('refresh')).toBe(false);
      expect(new TokenCipher(KEY).decrypt(saved.refreshToken, USER)).toBe(
        'refresh',
      );
      expect(google.saveEvent).toHaveBeenCalledWith(
        'access',
        EVENT,
        expect.objectContaining({ summary: 'Metge' }),
      );
      expect(google.deleteEvent).toHaveBeenCalledWith('access', 'old');
    });

    it('rejects a user who did not give access to the calendar', async () => {
      google.exchangeCode.mockResolvedValue({ ...grant, scopes: ['openid'] });

      await expect(service.connect(USER, CODE)).rejects.toThrow(
        ForbiddenException,
      );
      expect(linksRepo.save).not.toHaveBeenCalled();
    });

    it('makes Google ask again if it gives no refresh token', async () => {
      google.exchangeCode.mockResolvedValue({
        ...grant,
        refreshToken: undefined,
      });

      await expect(service.connect(USER, CODE)).rejects.toThrow(
        BadRequestException,
      );
      expect(google.revoke).toHaveBeenCalledWith('access');
      expect(linksRepo.save).not.toHaveBeenCalled();
    });

    it.each([
      [new GoogleApiError(400, 'invalid_grant'), BadRequestException],
      [new GoogleApiError(401, 'invalid_client'), ServiceUnavailableException],
      [new GoogleApiError(0), ServiceUnavailableException],
    ])('turns %s into its answer', async (error, expected) => {
      google.exchangeCode.mockRejectedValue(error);

      await expect(service.connect(USER, CODE)).rejects.toThrow(expected);
    });
  });

  describe('disconnect', () => {
    it('gives the access back and leaves the events', async () => {
      await service.disconnect(USER);

      expect(linksRepo.delete).toHaveBeenCalledWith({ userId: USER });
      expect(google.revoke).toHaveBeenCalledWith('refresh');
      expect(tripsRepo.update).toHaveBeenCalledWith(
        { userId: USER },
        { syncToGoogle: false, googleEventId: null },
      );
      expect(google.deleteEvent).not.toHaveBeenCalled();
    });

    it('works even if Google fails or the key changed', async () => {
      google.revoke.mockRejectedValue(new GoogleApiError(0));
      await service.disconnect(USER);
      await (await serviceWith('cd'.repeat(32))).disconnect(USER);

      expect(google.revoke).toHaveBeenCalledTimes(1);
      expect(linksRepo.delete).toHaveBeenCalledTimes(2);
    });
  });

  describe('sync', () => {
    it('writes the event and keeps its id', async () => {
      const synced = trip();

      await service.sync(synced);

      expect(google.refresh).toHaveBeenCalledWith('refresh');
      expect(google.saveEvent).toHaveBeenCalledWith(
        'access',
        EVENT,
        expect.anything(),
      );
      expect(tripsRepo.update).toHaveBeenCalledWith(
        { scheduledTripId: TRIP },
        { googleEventId: EVENT },
      );
      expect(synced.googleEventId).toBe(EVENT);
    });

    it('deletes the event of a trip turned off', async () => {
      const off = trip({ syncToGoogle: false, googleEventId: EVENT });

      await service.sync(off);

      expect(google.deleteEvent).toHaveBeenCalledWith('access', EVENT);
      expect(off.googleEventId).toBeNull();
    });

    it('does not call Google if there is nothing to copy', async () => {
      await service.sync(trip({ syncToGoogle: false }));
      linksRepo.findOneBy.mockResolvedValue(null);
      await service.sync(trip());

      expect(google.refresh).not.toHaveBeenCalled();
    });

    it('does not fail if Google does', async () => {
      const synced = trip();
      google.saveEvent.mockRejectedValue(new GoogleApiError(500));
      await service.sync(synced);
      google.refresh.mockRejectedValue(new GoogleApiError(0));
      await service.sync(synced);

      expect(synced.googleEventId).toBeNull();
      expect(tripsRepo.update).not.toHaveBeenCalled();
      expect(linksRepo.delete).not.toHaveBeenCalled();
    });

    it('forgets a permission Google no longer accepts', async () => {
      google.refresh.mockRejectedValue(
        new GoogleApiError(400, 'invalid_grant'),
      );

      await service.sync(trip());

      expect(linksRepo.delete).toHaveBeenCalledWith({ userId: USER });
      // What the user chose stays, for when they connect again
      expect(tripsRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('removeEvent', () => {
    it('deletes the event, if there is one', async () => {
      await service.removeEvent(trip());
      expect(google.deleteEvent).not.toHaveBeenCalled();

      await service.removeEvent(trip({ googleEventId: EVENT }));
      expect(google.deleteEvent).toHaveBeenCalledWith('access', EVENT);
    });

    it('does not fail if Google does', async () => {
      google.deleteEvent.mockRejectedValue(new GoogleApiError(500));

      await expect(
        service.removeEvent(trip({ googleEventId: EVENT })),
      ).resolves.toBeUndefined();
    });
  });
});
