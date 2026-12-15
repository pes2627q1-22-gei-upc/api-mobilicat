import { TokenService } from '@nestjs/authentication';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IsNull, QueryFailedError } from 'typeorm';
import { UserIdentity } from '../../database/entities/auth/user-identity.entity';
import { DeviceToken } from '../../database/entities/user/device-token.entity';
import { TripRecord } from '../../database/entities/user/trip-record.entity';
import { UserAvatar } from '../../database/entities/user/user-avatar.entity';
import { User } from '../../database/entities/user/user.entity';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
import type { UpdateMeDto } from './dto/update-me.dto';
import { UsersService } from './users.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
  email: 'marta@example.com',
  preferredName: 'Marta',
  bio: null,
  birthDate: null,
  isPremium: false,
  walkingSpeed: 1.4,
  bikingSpeed: 4.5,
  deletedAt: null,
};

const martaResponse = {
  userId: marta.userId,
  nickname: 'marta.vila',
  email: 'marta@example.com',
  preferredName: 'Marta',
  bio: null,
  birthDate: null,
  isPremium: false,
  walkingSpeed: 1.4,
  bikingSpeed: 4.5,
};

function uniqueViolation(constraint: string): QueryFailedError {
  return new QueryFailedError(
    'UPDATE "users"',
    [],
    Object.assign(new Error('duplicate key'), { code: '23505', constraint }),
  );
}

describe('UsersService', () => {
  let service: UsersService;
  // The manager a transaction hands to its callback
  const txManager = { softDelete: jest.fn(), delete: jest.fn() };
  const usersRepo = {
    findOneBy: jest.fn(),
    update: jest.fn(),
    manager: { transaction: jest.fn() },
  };
  const tokens = { revokeAll: jest.fn() };
  const googleCalendar = { forget: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    usersRepo.manager.transaction.mockImplementation(
      (work: (manager: typeof txManager) => Promise<unknown>) =>
        work(txManager),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: usersRepo },
        { provide: TokenService, useValue: tokens },
        { provide: GoogleCalendarService, useValue: googleCalendar },
      ],
    }).compile();

    service = moduleRef.get(UsersService);
  });

  describe('findPublic', () => {
    it('returns only the public fields', async () => {
      usersRepo.findOneBy.mockResolvedValue(marta);

      const user = await service.findPublic(marta.userId);

      expect(usersRepo.findOneBy).toHaveBeenCalledWith({
        userId: marta.userId,
      });
      expect(user).toEqual({
        userId: marta.userId,
        nickname: 'marta.vila',
        preferredName: 'Marta',
        bio: null,
        birthDate: null,
      });
    });

    it('answers 404 to an unknown or deleted user', async () => {
      usersRepo.findOneBy.mockResolvedValue(null);

      await expect(service.findPublic(marta.userId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('updates only the fields sent, of an active user', async () => {
      usersRepo.update.mockResolvedValue({ affected: 1 });
      usersRepo.findOneBy.mockResolvedValue({
        ...marta,
        preferredName: 'Marta V.',
        bio: 'Vaig en bus a la uni',
        birthDate: '2003-03-12',
      });

      const user = await service.update(marta.userId, {
        preferredName: 'Marta V.',
        bio: 'Vaig en bus a la uni',
        birthDate: '2003-03-12',
      });

      expect(usersRepo.update).toHaveBeenCalledWith(
        { userId: marta.userId, deletedAt: IsNull() },
        {
          preferredName: 'Marta V.',
          bio: 'Vaig en bus a la uni',
          birthDate: '2003-03-12',
        },
      );
      expect(user).toEqual({
        ...martaResponse,
        preferredName: 'Marta V.',
        bio: 'Vaig en bus a la uni',
        birthDate: '2003-03-12',
      });
    });

    it('removes the bio and the birth date sent as null', async () => {
      usersRepo.update.mockResolvedValue({ affected: 1 });
      usersRepo.findOneBy.mockResolvedValue(marta);

      await service.update(marta.userId, { bio: null, birthDate: null });

      expect(usersRepo.update).toHaveBeenCalledWith(
        { userId: marta.userId, deletedAt: IsNull() },
        { bio: null, birthDate: null },
      );
    });

    it('never changes the travel speeds', async () => {
      usersRepo.findOneBy.mockResolvedValue(marta);

      // Only a body that skipped the ValidationPipe could carry them
      await service.update(marta.userId, {
        walkingSpeed: 2,
      } as unknown as UpdateMeDto);

      expect(usersRepo.update).not.toHaveBeenCalled();
    });

    it('reads the user on an empty body', async () => {
      usersRepo.findOneBy.mockResolvedValue(marta);

      const user = await service.update(marta.userId, {});

      expect(usersRepo.update).not.toHaveBeenCalled();
      expect(user).toEqual(martaResponse);
    });

    it('never returns the password', async () => {
      usersRepo.update.mockResolvedValue({ affected: 1 });
      usersRepo.findOneBy.mockResolvedValue({
        ...marta,
        passwordSeed: Buffer.alloc(16),
        passwordHash: Buffer.alloc(32),
      });

      const user = await service.update(marta.userId, { nickname: 'marta' });

      expect(user).not.toHaveProperty('passwordSeed');
      expect(user).not.toHaveProperty('passwordHash');
    });

    it.each([
      ['uq_users_nickname', 'Nickname already in use'],
      ['uq_users_email', 'Email already in use'],
    ])('answers 409 to %s', async (constraint, message) => {
      usersRepo.update.mockRejectedValue(uniqueViolation(constraint));

      await expect(
        service.update(marta.userId, {
          nickname: 'pau',
          email: 'pau@example.com',
        }),
      ).rejects.toThrow(new ConflictException(message));
    });

    it('rethrows other database errors', async () => {
      const error = new Error('connection lost');
      usersRepo.update.mockRejectedValue(error);

      await expect(
        service.update(marta.userId, { nickname: 'pau' }),
      ).rejects.toBe(error);
    });

    it('answers 404 if the account was deleted meanwhile', async () => {
      usersRepo.update.mockResolvedValue({ affected: 0 });
      usersRepo.findOneBy.mockResolvedValue(null);

      await expect(
        service.update(marta.userId, { nickname: 'pau' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('soft deletes the user and drops its identities, devices, picture and trips', async () => {
      await service.remove(marta.userId);

      expect(usersRepo.manager.transaction).toHaveBeenCalledTimes(1);
      expect(txManager.softDelete).toHaveBeenCalledWith(User, {
        userId: marta.userId,
      });
      expect(txManager.delete).toHaveBeenCalledWith(UserIdentity, {
        userId: marta.userId,
      });
      expect(txManager.delete).toHaveBeenCalledWith(DeviceToken, {
        userId: marta.userId,
      });
      expect(txManager.delete).toHaveBeenCalledWith(UserAvatar, {
        userId: marta.userId,
      });
      expect(txManager.delete).toHaveBeenCalledWith(TripRecord, {
        userId: marta.userId,
      });
    });

    it('revokes the refresh tokens after the deletion', async () => {
      await service.remove(marta.userId);

      expect(tokens.revokeAll).toHaveBeenCalledWith(marta.userId);
      expect(tokens.revokeAll.mock.invocationCallOrder[0]).toBeGreaterThan(
        txManager.softDelete.mock.invocationCallOrder[0],
      );
    });

    it('gives back the access to Google Calendar', async () => {
      await service.remove(marta.userId);

      expect(googleCalendar.forget).toHaveBeenCalledWith(marta.userId);
    });

    it('revokes nothing if the deletion fails', async () => {
      txManager.softDelete.mockRejectedValue(new Error('connection lost'));

      await expect(service.remove(marta.userId)).rejects.toThrow(
        'connection lost',
      );
      expect(tokens.revokeAll).not.toHaveBeenCalled();
      expect(googleCalendar.forget).not.toHaveBeenCalled();
    });
  });
});
