import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UserSettings } from '../../database/entities/user/user-settings.entity';
import { User } from '../../database/entities/user/user.entity';
import { AllowedTransitMode } from '../routes/enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../routes/enums/routing-preference.enum';
import { Language } from './enums/language.enum';
import { DEFAULT_SETTINGS, PreferencesService } from './preferences.service';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';

const settings = {
  userId: USER,
  language: 'es',
  vibrateOnArrival: true,
  notifyIncidents: false,
  notifyDeparture: true,
  departureNotice: 5,
  recommendationsEnabled: false,
  routingPreference: RoutingPreference.LESS_WALKING,
  transitModes: [AllowedTransitMode.BUS, AllowedTransitMode.TRAM],
  wheelchair: true,
  useOwnBike: false,
  useBikeShare: true,
} as UserSettings;

function userWith(settings: UserSettings | null): User {
  return {
    userId: USER,
    walkingSpeed: 1.2,
    bikingSpeed: 5,
    settings,
  } as User;
}

describe('PreferencesService', () => {
  let service: PreferencesService;
  const manager = { upsert: jest.fn(), update: jest.fn() };
  const usersRepo = {
    findOne: jest.fn(),
    manager: { transaction: jest.fn() },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    usersRepo.manager.transaction.mockImplementation(
      (work: (m: typeof manager) => Promise<unknown>) => work(manager),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        PreferencesService,
        { provide: getRepositoryToken(User), useValue: usersRepo },
      ],
    }).compile();

    service = moduleRef.get(PreferencesService);
  });

  describe('get', () => {
    it('returns the saved settings and the speeds', async () => {
      usersRepo.findOne.mockResolvedValue(userWith(settings));

      await expect(service.get(USER)).resolves.toEqual({
        language: Language.ES,
        vibrateOnArrival: true,
        notifyIncidents: false,
        notifyDeparture: true,
        departureNotice: 5,
        recommendationsEnabled: false,
        walkingSpeed: 1.2,
        bikingSpeed: 5,
        routingPreference: RoutingPreference.LESS_WALKING,
        transitModes: [AllowedTransitMode.BUS, AllowedTransitMode.TRAM],
        wheelchair: true,
        useOwnBike: false,
        useBikeShare: true,
      });
      expect(usersRepo.findOne).toHaveBeenCalledWith({
        where: { userId: USER },
        relations: { settings: true },
      });
    });

    it('returns the defaults for a user who never changed them', async () => {
      usersRepo.findOne.mockResolvedValue(userWith(null));

      await expect(service.get(USER)).resolves.toEqual({
        ...DEFAULT_SETTINGS,
        walkingSpeed: 1.2,
        bikingSpeed: 5,
      });
    });

    it('allows every kind of public transport by default', async () => {
      usersRepo.findOne.mockResolvedValue(userWith(null));

      await expect(service.get(USER)).resolves.toMatchObject({
        routingPreference: RoutingPreference.FASTEST,
        transitModes: Object.values(AllowedTransitMode),
        wheelchair: false,
        useOwnBike: false,
        useBikeShare: false,
      });
    });

    it('fails for an unknown user', async () => {
      usersRepo.findOne.mockResolvedValue(null);

      await expect(service.get(USER)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('update', () => {
    beforeEach(() => {
      usersRepo.findOne.mockResolvedValue(userWith(settings));
    });

    it('upserts only the settings sent', async () => {
      await service.update(USER, { language: Language.EN, departureNotice: 0 });

      expect(manager.upsert).toHaveBeenCalledWith(
        UserSettings,
        { userId: USER, language: Language.EN, departureNotice: 0 },
        ['userId'],
      );
      expect(manager.update).not.toHaveBeenCalled();
    });

    it('updates only the speeds sent, on the user', async () => {
      await service.update(USER, { walkingSpeed: 1 });

      expect(manager.update).toHaveBeenCalledWith(
        User,
        { userId: USER },
        { walkingSpeed: 1 },
      );
      expect(manager.upsert).not.toHaveBeenCalled();
    });

    it('changes settings and speeds in one transaction', async () => {
      await service.update(USER, { notifyIncidents: true, bikingSpeed: 6 });

      expect(usersRepo.manager.transaction).toHaveBeenCalledTimes(1);
      expect(manager.upsert).toHaveBeenCalledWith(
        UserSettings,
        { userId: USER, notifyIncidents: true },
        ['userId'],
      );
      expect(manager.update).toHaveBeenCalledWith(
        User,
        { userId: USER },
        { bikingSpeed: 6 },
      );
    });

    it('upserts the route preferences with the other settings', async () => {
      const route = {
        routingPreference: RoutingPreference.FEWEST_TRANSFERS,
        transitModes: [AllowedTransitMode.SUBWAY],
        wheelchair: false,
        useOwnBike: true,
        useBikeShare: false,
      };
      await service.update(USER, route);

      expect(manager.upsert).toHaveBeenCalledWith(
        UserSettings,
        { userId: USER, ...route },
        ['userId'],
      );
      expect(manager.update).not.toHaveBeenCalled();
    });

    it('keeps false values', async () => {
      await service.update(USER, { vibrateOnArrival: false });

      expect(manager.upsert).toHaveBeenCalledWith(
        UserSettings,
        { userId: USER, vibrateOnArrival: false },
        ['userId'],
      );
    });

    it('returns all the preferences after the change', async () => {
      await expect(
        service.update(USER, { language: Language.ES }),
      ).resolves.toEqual(expect.objectContaining({ walkingSpeed: 1.2 }));
      expect(usersRepo.findOne).toHaveBeenCalled();
    });

    it('rejects an update with nothing to change', async () => {
      await expect(service.update(USER, {})).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(usersRepo.manager.transaction).not.toHaveBeenCalled();
    });

    it('does not return when the transaction fails', async () => {
      manager.upsert.mockRejectedValue(new Error('db down'));

      await expect(
        service.update(USER, { language: Language.ES }),
      ).rejects.toThrow('db down');
      expect(usersRepo.findOne).not.toHaveBeenCalled();
    });
  });
});
