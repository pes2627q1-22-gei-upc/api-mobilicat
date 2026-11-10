import { TokenService } from '@nestjs/authentication';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { User } from '../../database/entities/user/user.entity';
import { AuthService } from './auth.service';
import { UserResponseDto } from './dto/user-response.dto';
import { AuthMethod } from './enums/auth-method.enum';
import { PasswordService } from './password.service';

const digest = {
  passwordSeed: Buffer.alloc(16, 1),
  passwordHash: Buffer.alloc(32, 2),
};

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
  email: 'marta@example.com',
  preferredName: 'Marta',
  isPremium: false,
  walkingSpeed: 1.4,
  bikingSpeed: 4.5,
  deletedAt: null,
  ...digest,
} as unknown as User;

const martaResponse = {
  userId: marta.userId,
  nickname: 'marta.vila',
  email: 'marta@example.com',
  preferredName: 'Marta',
  isPremium: false,
  walkingSpeed: 1.4,
  bikingSpeed: 4.5,
};

const pair = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  expiresIn: 900,
};

const tokensResponse = { ...pair, tokenType: 'Bearer' };

function uniqueViolation(constraint: string): QueryFailedError {
  return new QueryFailedError(
    'INSERT INTO "users"',
    [],
    Object.assign(new Error('duplicate key'), { code: '23505', constraint }),
  );
}

describe('AuthService', () => {
  let service: AuthService;
  const qb = {
    addSelect: jest.fn(),
    where: jest.fn(),
    getOne: jest.fn(),
  };
  const usersRepo = {
    create: jest.fn(),
    save: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  const passwords = { hash: jest.fn(), verify: jest.fn() };
  const tokens = { issue: jest.fn(), refresh: jest.fn(), revoke: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    usersRepo.create.mockImplementation((fields: Partial<User>) => ({
      ...fields,
    }));
    usersRepo.createQueryBuilder.mockReturnValue(qb);
    qb.addSelect.mockReturnValue(qb);
    qb.where.mockReturnValue(qb);
    passwords.hash.mockResolvedValue(digest);
    tokens.issue.mockResolvedValue(pair);

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: usersRepo },
        { provide: PasswordService, useValue: passwords },
        { provide: TokenService, useValue: tokens },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  describe('register', () => {
    const dto = {
      nickname: 'marta.vila',
      email: 'marta@example.com',
      password: 'correct horse battery',
      preferredName: 'Marta',
    };

    it('saves the user with the hashed password and signs it in', async () => {
      usersRepo.save.mockImplementation((user: User) =>
        Object.assign(user, {
          userId: marta.userId,
          isPremium: false,
          walkingSpeed: 1.4,
          bikingSpeed: 4.5,
        }),
      );

      const response = await service.register(dto);

      expect(passwords.hash).toHaveBeenCalledWith('correct horse battery');
      expect(usersRepo.create).toHaveBeenCalledWith({
        nickname: 'marta.vila',
        email: 'marta@example.com',
        preferredName: 'Marta',
        ...digest,
      });
      expect(usersRepo.save).toHaveBeenCalledWith(
        usersRepo.create.mock.results[0].value,
      );
      expect(tokens.issue).toHaveBeenCalledWith(marta.userId, {
        method: AuthMethod.PASSWORD,
      });
      expect(response).toEqual({ ...tokensResponse, user: martaResponse });
      expect(response.user).toBeInstanceOf(UserResponseDto);
    });

    it('defaults the preferred name to the nickname', async () => {
      usersRepo.save.mockImplementation((user: User) =>
        Object.assign(user, { userId: marta.userId }),
      );

      await service.register({ ...dto, preferredName: undefined });

      expect(usersRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ preferredName: 'marta.vila' }),
      );
    });

    it.each([
      ['uq_users_nickname', 'Nickname already in use'],
      ['uq_users_email', 'Email already in use'],
    ])(
      'throws ConflictException when %s is violated',
      async (constraint, message) => {
        usersRepo.save.mockRejectedValue(uniqueViolation(constraint));

        await expect(service.register(dto)).rejects.toThrow(
          new ConflictException(message),
        );
        expect(tokens.issue).not.toHaveBeenCalled();
      },
    );

    it('rethrows any other database error', async () => {
      const error = uniqueViolation('some_other_constraint');
      usersRepo.save.mockRejectedValue(error);

      await expect(service.register(dto)).rejects.toBe(error);
    });
  });

  describe('login', () => {
    it('finds the user by nickname and signs it in', async () => {
      qb.getOne.mockResolvedValue(marta);
      passwords.verify.mockResolvedValue(true);

      const response = await service.login({
        identifier: 'marta.vila',
        password: 'correct horse battery',
      });

      expect(qb.addSelect).toHaveBeenCalledWith([
        'user.passwordSeed',
        'user.passwordHash',
      ]);
      expect(qb.where).toHaveBeenCalledWith('user.nickname = :value', {
        value: 'marta.vila',
      });
      expect(passwords.verify).toHaveBeenCalledWith(
        'correct horse battery',
        marta,
      );
      expect(tokens.issue).toHaveBeenCalledWith(marta.userId, {
        method: AuthMethod.PASSWORD,
      });
      expect(response).toEqual({ ...tokensResponse, user: martaResponse });
    });

    it('finds the user by email, in lowercase, when it has an @', async () => {
      qb.getOne.mockResolvedValue(marta);
      passwords.verify.mockResolvedValue(true);

      await service.login({
        identifier: 'Marta@Example.com',
        password: 'correct horse battery',
      });

      expect(qb.where).toHaveBeenCalledWith('user.email = :value', {
        value: 'marta@example.com',
      });
    });

    it('throws UnauthorizedException for a wrong password', async () => {
      qb.getOne.mockResolvedValue(marta);
      passwords.verify.mockResolvedValue(false);

      await expect(
        service.login({ identifier: 'marta.vila', password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(tokens.issue).not.toHaveBeenCalled();
    });

    it('checks a password for an unknown user too, then throws', async () => {
      qb.getOne.mockResolvedValue(null);
      passwords.verify.mockResolvedValue(false);

      await expect(
        service.login({ identifier: 'nobody', password: 'whatever' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(passwords.verify).toHaveBeenCalledWith('whatever', null);
      expect(tokens.issue).not.toHaveBeenCalled();
    });
  });

  describe('refresh', () => {
    it('returns the new tokens', async () => {
      tokens.refresh.mockResolvedValue(pair);

      await expect(service.refresh('old-refresh-token')).resolves.toEqual(
        tokensResponse,
      );
      expect(tokens.refresh).toHaveBeenCalledWith('old-refresh-token');
    });
  });

  describe('logout', () => {
    it('revokes the refresh token', async () => {
      tokens.revoke.mockResolvedValue(true);

      await service.logout('refresh-token');

      expect(tokens.revoke).toHaveBeenCalledWith('refresh-token');
    });
  });
});
