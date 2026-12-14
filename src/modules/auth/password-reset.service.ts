import { createHmac, timingSafeEqual } from 'node:crypto';
import { TokenService } from '@nestjs/authentication';
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Equal, IsNull, Repository } from 'typeorm';
import type { EnvironmentVariables } from '../../config/env.validation';
import { User } from '../../database/entities/user/user.entity';
import { MailService } from '../mail/mail.service';
import { Language } from '../preferences/enums/language.enum';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { passwordResetMail } from './mails/password-reset.mail';
import { PasswordService } from './password.service';

/** Path of the app's screen that sets a new password, on `APP_URL`. */
export const RESET_PASSWORD_PATH = '/reset-password';
// The email says "1 hour" (password-reset.mail.ts)
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

// `<userId>.<expiry, ms since 1970>.<signature>`, with no character that a
// URL has to escape
const TOKEN_PATTERN =
  /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(\d{13})\.([\w-]{43})$/;

/**
 * Password recovery by email. The token of the link is not stored: it is
 * signed together with the user's current email and password hash, so setting
 * a password, or changing the email, voids every link sent before.
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  private readonly appUrl: string;
  private readonly key: Buffer;

  constructor(
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly mail: MailService,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.appUrl = config.get('APP_URL', { infer: true });
    // A key of its own, so that a signature is of no use as an access token
    this.key = createHmac(
      'sha256',
      config.get('JWT_ACCESS_SECRET', { infer: true }),
    )
      .update('password-reset')
      .digest();
  }

  /**
   * Emails a link to set a new password, also to an account that only signs
   * in with Google. An unknown email gets the same answer.
   */
  async request({ email, language }: ForgotPasswordDto): Promise<void> {
    if (!this.mail.enabled) {
      throw new ServiceUnavailableException('Email is not configured');
    }
    const user = await this.findWithHash({ email });
    if (!user) {
      return;
    }
    const link = `${this.appUrl}${RESET_PASSWORD_PATH}?token=${this.tokenOf(user)}`;
    // Not awaited: the time to answer would reveal which emails have an
    // account
    void this.mail
      .send(passwordResetMail(user.email, link, language ?? Language.CA))
      .catch((error: Error) =>
        this.logger.error(`Password reset email not sent: ${error.message}`),
      );
  }

  /**
   * Sets the password with the token of the link, and signs the account out
   * on every device. 401 if the token is invalid, expired or already used.
   */
  async reset({ token, password }: ResetPasswordDto): Promise<void> {
    const user = await this.verify(token);
    const { affected } = await this.usersRepo.update(
      {
        userId: user.userId,
        // Of two requests with the same link, only one gets here first
        passwordHash: user.passwordHash ? Equal(user.passwordHash) : IsNull(),
        deletedAt: IsNull(),
      },
      await this.passwords.hash(password),
    );
    if (affected !== 1) {
      throw invalidToken();
    }
    // Whoever knew the old password may still be signed in
    await this.tokens.revokeAll(user.userId);
  }

  private tokenOf(user: User): string {
    const expiry = String(Date.now() + RESET_TOKEN_TTL_MS);
    const signature = this.sign(user, expiry).toString('base64url');
    return `${user.userId}.${expiry}.${signature}`;
  }

  private async verify(token: string): Promise<User> {
    const [, userId, expiry, signature] = TOKEN_PATTERN.exec(token) ?? [];
    if (!userId || Number(expiry) <= Date.now()) {
      throw invalidToken();
    }
    const user = await this.findWithHash({ userId });
    if (
      !user ||
      !timingSafeEqual(
        this.sign(user, expiry),
        Buffer.from(signature, 'base64url'),
      )
    ) {
      throw invalidToken();
    }
    return user;
  }

  private sign(user: User, expiry: string): Buffer {
    const hash = user.passwordHash?.toString('hex') ?? '';
    return createHmac('sha256', this.key)
      .update([user.userId, expiry, user.email, hash].join('\n'))
      .digest();
  }

  /** The active user, with its password hash (null without a password). */
  private findWithHash(
    where: { email: string } | { userId: string },
  ): Promise<User | null> {
    return this.usersRepo
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where(where)
      .getOne();
  }
}

function invalidToken(): UnauthorizedException {
  return new UnauthorizedException('Invalid or expired reset link');
}
