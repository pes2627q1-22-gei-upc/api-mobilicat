import { TokenService } from '@nestjs/authentication';
import {
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Equal, IsNull } from 'typeorm';
import { User } from '../../database/entities/user/user.entity';
import { type Mail, MailService } from '../mail/mail.service';
import { Language } from '../preferences/enums/language.enum';
import {
  PasswordResetService,
  RESET_TOKEN_TTL_MS,
} from './password-reset.service';
import { PasswordService } from './password.service';

const NOW = new Date('2026-12-12T10:00:00Z');

const oldHash = Buffer.alloc(32, 2);
const newDigest = {
  passwordSeed: Buffer.alloc(16, 3),
  passwordHash: Buffer.alloc(32, 4),
};

describe('PasswordResetService', () => {
  let service: PasswordResetService;
  let marta: User;
  const qb = { addSelect: jest.fn(), where: jest.fn(), getOne: jest.fn() };
  const usersRepo = { createQueryBuilder: jest.fn(), update: jest.fn() };
  const passwords = { hash: jest.fn() };
  const tokens = { revokeAll: jest.fn() };
  const mail = { enabled: true, send: jest.fn() };

  const build = async (secret = 'test-secret-of-at-least-32-characters') => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        PasswordResetService,
        { provide: getRepositoryToken(User), useValue: usersRepo },
        { provide: PasswordService, useValue: passwords },
        { provide: TokenService, useValue: tokens },
        { provide: MailService, useValue: mail },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            APP_URL: 'https://mobili.cat',
            JWT_ACCESS_SECRET: secret,
          }),
        },
      ],
    }).compile();
    return moduleRef.get(PasswordResetService);
  };

  /** Asks for the email and returns the token of its link. */
  const requestToken = async (): Promise<string> => {
    mail.send.mockClear();
    await service.request({ email: marta.email });
    const [{ text }] = mail.send.mock.calls[0] as [Mail];
    const url = /https:\/\/\S+/.exec(text)![0];
    return new URL(url).searchParams.get('token')!;
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: NOW });
    marta = {
      userId: '6f1c2e3d-0000-4000-8000-000000000001',
      email: 'marta@example.com',
      passwordHash: oldHash,
    } as User;
    mail.enabled = true;
    mail.send.mockResolvedValue(undefined);
    usersRepo.createQueryBuilder.mockReturnValue(qb);
    qb.addSelect.mockReturnValue(qb);
    qb.where.mockReturnValue(qb);
    qb.getOne.mockImplementation(() => Promise.resolve(marta));
    usersRepo.update.mockResolvedValue({ affected: 1 });
    passwords.hash.mockResolvedValue(newDigest);
    service = await build();
  });

  afterEach(() => jest.useRealTimers());

  describe('request', () => {
    it('emails a link to the app, in the language asked for', async () => {
      await service.request({
        email: 'marta@example.com',
        language: Language.ES,
      });

      expect(qb.where).toHaveBeenCalledWith({ email: 'marta@example.com' });
      expect(mail.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'marta@example.com',
          subject: 'Cambia tu contraseña de MobiliCat',
          text: expect.stringContaining(
            'https://mobili.cat/reset-password?token=',
          ),
        }),
      );
    });

    it('answers the same, and sends nothing, for an unknown email', async () => {
      qb.getOne.mockResolvedValue(null);

      await expect(
        service.request({ email: 'nobody@example.com' }),
      ).resolves.toBeUndefined();
      expect(mail.send).not.toHaveBeenCalled();
    });

    it('neither waits for the email nor fails with it', async () => {
      const log = jest.spyOn(Logger.prototype, 'error').mockReturnValue();
      let fail!: (error: Error) => void;
      mail.send.mockReturnValue(
        new Promise((_resolve, reject) => {
          fail = reject;
        }),
      );

      await service.request({ email: 'marta@example.com' });
      fail(new Error('status 403'));
      await Promise.resolve();
      await Promise.resolve();

      expect(log).toHaveBeenCalledWith(
        'Password reset email not sent: status 403',
      );
    });

    it('is a 503 without email, before looking for the account', async () => {
      mail.enabled = false;

      await expect(
        service.request({ email: 'marta@example.com' }),
      ).rejects.toThrow(ServiceUnavailableException);
      expect(usersRepo.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('reset', () => {
    const password = 'a new password';

    const expectRefused = async (token: string) => {
      await expect(service.reset({ token, password })).rejects.toThrow(
        new UnauthorizedException('Invalid or expired reset link'),
      );
      expect(tokens.revokeAll).not.toHaveBeenCalled();
    };

    it('sets the password and signs out every device', async () => {
      const token = await requestToken();

      await service.reset({ token, password });

      expect(passwords.hash).toHaveBeenCalledWith(password);
      expect(usersRepo.update).toHaveBeenCalledWith(
        {
          userId: marta.userId,
          passwordHash: Equal(oldHash),
          deletedAt: IsNull(),
        },
        newDigest,
      );
      expect(tokens.revokeAll).toHaveBeenCalledWith(marta.userId);
    });

    it('gives a password to an account that only had Google', async () => {
      marta.passwordHash = null;
      const token = await requestToken();

      await service.reset({ token, password });

      expect(usersRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ passwordHash: IsNull() }),
        newDigest,
      );
    });

    it('accepts the link until it expires', async () => {
      const token = await requestToken();

      jest.setSystemTime(NOW.getTime() + RESET_TOKEN_TTL_MS - 1);
      await service.reset({ token, password });
      expect(usersRepo.update).toHaveBeenCalledTimes(1);

      tokens.revokeAll.mockClear();
      jest.setSystemTime(NOW.getTime() + RESET_TOKEN_TTL_MS);
      await expectRefused(token);
    });

    it('refuses a link already used: the password is another one', async () => {
      const token = await requestToken();
      marta.passwordHash = newDigest.passwordHash;

      await expectRefused(token);
      expect(usersRepo.update).not.toHaveBeenCalled();
    });

    it('refuses a link sent to an email the account no longer has', async () => {
      const token = await requestToken();
      marta.email = 'marta.new@example.com';

      await expectRefused(token);
    });

    it('refuses the second of two requests at the same time', async () => {
      const token = await requestToken();
      usersRepo.update.mockResolvedValue({ affected: 0 });

      await expectRefused(token);
    });

    it('refuses the link of a deleted account', async () => {
      const token = await requestToken();
      qb.getOne.mockResolvedValue(null);

      await expectRefused(token);
    });

    it('refuses a link signed with another secret', async () => {
      const token = await requestToken();
      service = await build('another-secret-of-at-least-32-characters');

      await expectRefused(token);
    });

    it('refuses a changed expiry, or the link of another user', async () => {
      const [userId, expiry, signature] = (await requestToken()).split('.');
      await expectRefused(`${userId}.${Number(expiry) + 1}.${signature}`);

      const otherId = userId.replace(/1$/, '2');
      marta.userId = otherId;
      await expectRefused(`${otherId}.${expiry}.${signature}`);
    });

    it.each(['', 'abc', 'a.b.c', `${'x'.repeat(36)}.1.${'y'.repeat(43)}`])(
      'refuses %j without reading the database',
      async (token) => {
        await expectRefused(token);
        expect(usersRepo.createQueryBuilder).not.toHaveBeenCalled();
      },
    );
  });
});
