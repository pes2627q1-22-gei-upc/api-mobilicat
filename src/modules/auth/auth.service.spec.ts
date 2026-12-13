import { TokenService } from '@nestjs/authentication';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IsNull, Not, QueryFailedError } from 'typeorm';
import { UserIdentity } from '../../database/entities/auth/user-identity.entity';
import { User } from '../../database/entities/user/user.entity';
import { TIdentityProvider } from '../../database/enums';
import { AuthService } from './auth.service';
import { UserResponseDto } from './dto/user-response.dto';
import { AuthMethod } from './enums/auth-method.enum';
import { GoogleIdTokenService } from './google-id-token.service';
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

// A new account has no bio or birth date: null, never missing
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
  // The manager a transaction hands to its callback
  const txManager = { save: jest.fn(), insert: jest.fn() };
  const usersRepo = {
    create: jest.fn(),
    save: jest.fn(),
    createQueryBuilder: jest.fn(),
    findOneBy: jest.fn(),
    existsBy: jest.fn(),
    update: jest.fn(),
    manager: { transaction: jest.fn() },
  };
  const passwords = { hash: jest.fn(), verify: jest.fn() };
  const tokens = { issue: jest.fn(), refresh: jest.fn(), revoke: jest.fn() };
  const googleIdTokens = { verify: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    usersRepo.create.mockImplementation((fields: Partial<User>) => ({
      ...fields,
    }));
    usersRepo.createQueryBuilder.mockReturnValue(qb);
    usersRepo.manager.transaction.mockImplementation(
      (work: (manager: typeof txManager) => Promise<unknown>) =>
        work(txManager),
    );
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
        { provide: GoogleIdTokenService, useValue: googleIdTokens },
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
      expect(response).toEqual({
        ...tokensResponse,
        user: martaResponse,
        hasPassword: true,
      });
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
      expect(response).toEqual({
        ...tokensResponse,
        user: martaResponse,
        hasPassword: true,
      });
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

  describe('loginWithGoogle', () => {
    const google = {
      sub: '110169484474386276334',
      email: 'marta@gmail.com',
      name: 'Marta',
    };

    /** No user has this Google account yet, and the email is free. */
    function firstSignIn(): void {
      usersRepo.findOneBy.mockResolvedValue(null);
      usersRepo.existsBy.mockResolvedValue(false);
      txManager.save.mockImplementation((user: User) =>
        Object.assign(user, { userId: marta.userId }),
      );
    }

    beforeEach(() => {
      googleIdTokens.verify.mockResolvedValue(google);
    });

    it('signs in the user linked to the Google account', async () => {
      usersRepo.findOneBy.mockResolvedValue(marta);
      usersRepo.existsBy.mockResolvedValue(true);

      const response = await service.loginWithGoogle('google-id-token');

      expect(googleIdTokens.verify).toHaveBeenCalledWith('google-id-token');
      expect(usersRepo.findOneBy).toHaveBeenCalledWith({
        identities: { provider: TIdentityProvider.GOOGLE, subject: google.sub },
      });
      expect(usersRepo.manager.transaction).not.toHaveBeenCalled();
      expect(tokens.issue).toHaveBeenCalledWith(marta.userId, {
        method: AuthMethod.GOOGLE,
      });
      expect(usersRepo.existsBy).toHaveBeenCalledWith({
        userId: marta.userId,
        passwordHash: Not(IsNull()),
      });
      expect(response).toEqual({
        ...tokensResponse,
        user: martaResponse,
        hasPassword: true,
      });
    });

    it('creates the user, without a password, and its identity together', async () => {
      firstSignIn();

      const response = await service.loginWithGoogle('google-id-token');

      expect(response.hasPassword).toBe(false);
      expect(usersRepo.existsBy).toHaveBeenCalledWith({
        email: 'marta@gmail.com',
      });
      expect(usersRepo.create).toHaveBeenCalledWith({
        nickname: 'marta',
        email: 'marta@gmail.com',
        preferredName: 'Marta',
      });
      expect(txManager.save).toHaveBeenCalledWith(
        usersRepo.create.mock.results[0].value,
      );
      expect(txManager.insert).toHaveBeenCalledWith(UserIdentity, {
        provider: TIdentityProvider.GOOGLE,
        subject: google.sub,
        userId: marta.userId,
      });
      expect(tokens.issue).toHaveBeenCalledWith(marta.userId, {
        method: AuthMethod.GOOGLE,
      });
    });

    it('defaults the preferred name to the nickname', async () => {
      firstSignIn();
      googleIdTokens.verify.mockResolvedValue({ ...google, name: undefined });

      await service.loginWithGoogle('google-id-token');

      expect(usersRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ preferredName: 'marta' }),
      );
    });

    it('adds 4 digits to a nickname already taken', async () => {
      firstSignIn();
      usersRepo.existsBy.mockImplementation(
        ({ nickname }: { nickname?: string }) =>
          Promise.resolve(nickname === 'marta'),
      );

      await service.loginWithGoogle('google-id-token');

      expect(usersRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          nickname: expect.stringMatching(/^marta\d{4}$/),
        }),
      );
    });

    it('throws ConflictException when the email already has an account', async () => {
      firstSignIn();
      usersRepo.existsBy.mockResolvedValue(true);

      await expect(service.loginWithGoogle('google-id-token')).rejects.toThrow(
        new ConflictException(
          'Email already registered: log in with your password',
        ),
      );
      expect(usersRepo.manager.transaction).not.toHaveBeenCalled();
      expect(tokens.issue).not.toHaveBeenCalled();
    });

    it.each([
      ['pk_user_identities', 'Google account already in use'],
      ['uq_users_email', 'Email already in use'],
      ['uq_users_nickname', 'Nickname already in use'],
    ])(
      'throws ConflictException when %s is violated',
      async (constraint, message) => {
        firstSignIn();
        usersRepo.manager.transaction.mockRejectedValue(
          uniqueViolation(constraint),
        );

        await expect(
          service.loginWithGoogle('google-id-token'),
        ).rejects.toThrow(new ConflictException(message));
        expect(tokens.issue).not.toHaveBeenCalled();
      },
    );

    it('rejects an invalid token before touching the database', async () => {
      googleIdTokens.verify.mockRejectedValue(
        new UnauthorizedException('Invalid Google token'),
      );

      await expect(service.loginWithGoogle('bad-token')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(usersRepo.findOneBy).not.toHaveBeenCalled();
    });
  });

  describe('createPassword', () => {
    it('sets the password of an account without one', async () => {
      usersRepo.update.mockResolvedValue({ affected: 1 });

      await service.createPassword(marta.userId, 'correct horse battery');

      expect(passwords.hash).toHaveBeenCalledWith('correct horse battery');
      expect(usersRepo.update).toHaveBeenCalledWith(
        {
          userId: marta.userId,
          passwordHash: IsNull(),
          deletedAt: IsNull(),
        },
        digest,
      );
    });

    it('throws ConflictException if the account has one already', async () => {
      usersRepo.update.mockResolvedValue({ affected: 0 });

      await expect(
        service.createPassword(marta.userId, 'correct horse battery'),
      ).rejects.toThrow(ConflictException);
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
