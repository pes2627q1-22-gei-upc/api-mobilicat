import { randomInt } from 'node:crypto';
import { TokenService, type TokenPair } from '@nestjs/authentication';
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { IsNull, Not, QueryFailedError, Repository } from 'typeorm';
import { UserIdentity } from '../../database/entities/auth/user-identity.entity';
import { User } from '../../database/entities/user/user.entity';
import { TIdentityProvider } from '../../database/enums';
import { AuthResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { TokensResponseDto } from './dto/tokens-response.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { AuthMethod } from './enums/auth-method.enum';
import {
  type GoogleAccount,
  GoogleIdTokenService,
} from './google-id-token.service';
import { nicknameFromEmail } from './helpers/nickname.helper';
import { PasswordService } from './password.service';

const PG_UNIQUE_VIOLATION = '23505';

// Unique constraints met on sign-up, by what they guard. Nickname and email
// are unique among active accounts.
const UNIQUE_FIELDS: Record<string, string> = {
  uq_users_nickname: 'Nickname',
  uq_users_email: 'Email',
  pk_user_identities: 'Google account',
};

/** A user in our format. Only the exposed fields: never the password. */
export function toUserResponse(user: User): UserResponseDto {
  return plainToInstance(UserResponseDto, user, {
    excludeExtraneousValues: true,
  });
}

function toTokensResponse(tokens: TokenPair): TokensResponseDto {
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    tokenType: 'Bearer',
    expiresIn: tokens.expiresIn,
  };
}

/** A 409 for a nickname or email already in use, else undefined. */
export function conflictOf(error: unknown): ConflictException | undefined {
  if (!(error instanceof QueryFailedError)) {
    return undefined;
  }
  const { code, constraint } = error.driverError as {
    code?: string;
    constraint?: string;
  };
  const field =
    code === PG_UNIQUE_VIOLATION && constraint
      ? UNIQUE_FIELDS[constraint]
      : undefined;
  return field ? new ConflictException(`${field} already in use`) : undefined;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly googleIdTokens: GoogleIdTokenService,
  ) {}

  /** Creates an account with a password (409 if taken) and signs it in. */
  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    const user = this.usersRepo.create({
      nickname: dto.nickname,
      email: dto.email,
      preferredName: dto.preferredName ?? dto.nickname,
      ...(await this.passwords.hash(dto.password)),
    });
    try {
      await this.usersRepo.save(user);
    } catch (error) {
      throw conflictOf(error) ?? error;
    }
    return this.signIn(user, AuthMethod.PASSWORD);
  }

  /** Signs in with a nickname or email and a password: 401 if wrong. */
  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.findWithPassword(dto.identifier);
    // Checked for unknown users too, so the answer takes as long either way
    const valid = await this.passwords.verify(dto.password, user);
    if (!user || !valid) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.signIn(user, AuthMethod.PASSWORD);
  }

  /**
   * Signs in with an ID token from Google Sign-In, creating the account on the
   * first sign-in. 409 if its email already has an account: we never link
   * them, since registering does not verify the email.
   */
  async loginWithGoogle(idToken: string): Promise<AuthResponseDto> {
    const google = await this.googleIdTokens.verify(idToken);
    // A soft-deleted user is not found
    const user =
      (await this.usersRepo.findOneBy({
        identities: { provider: TIdentityProvider.GOOGLE, subject: google.sub },
      })) ?? (await this.registerWithGoogle(google));
    return this.signIn(user, AuthMethod.GOOGLE);
  }

  /**
   * Gives a password to an account created with Google, so it can also sign
   * in with it. 409 if it has one already: an access token alone never
   * replaces a password.
   */
  async createPassword(userId: string, password: string): Promise<void> {
    const { affected } = await this.usersRepo.update(
      { userId, passwordHash: IsNull(), deletedAt: IsNull() },
      await this.passwords.hash(password),
    );
    if (affected !== 1) {
      throw new ConflictException('The account already has a password');
    }
  }

  /**
   * Exchanges a refresh token for new tokens. An invalid, expired or reused
   * one is a 401; reusing one also signs that device out.
   */
  async refresh(refreshToken: string): Promise<TokensResponseDto> {
    return toTokensResponse(await this.tokens.refresh(refreshToken));
  }

  /**
   * Signs out the device that holds the refresh token. Its access token stays
   * valid until it expires. Unknown tokens are ignored, without saying so.
   */
  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revoke(refreshToken);
  }

  /**
   * Issues the tokens of a user who already proved who they are. Every sign-in
   * method (a password, Google) ends here.
   */
  async signIn(user: User, method: AuthMethod): Promise<AuthResponseDto> {
    const tokens = await this.tokens.issue(user.userId, { method });
    return Object.assign(toTokensResponse(tokens), {
      user: toUserResponse(user),
      hasPassword:
        method === AuthMethod.PASSWORD ||
        (await this.usersRepo.existsBy({
          userId: user.userId,
          passwordHash: Not(IsNull()),
        })),
    });
  }

  /** Creates the account of a new Google user, without a password. */
  private async registerWithGoogle({
    sub,
    email,
    name,
  }: GoogleAccount): Promise<User> {
    // Linking would let whoever registered this email first keep access
    if (await this.usersRepo.existsBy({ email })) {
      throw new ConflictException(
        'Email already registered: log in with your password',
      );
    }
    const nickname = await this.freeNickname(email);
    const user = this.usersRepo.create({
      nickname,
      email,
      preferredName: name ?? nickname,
    });
    try {
      // Both or neither: a user without its identity could never sign in
      await this.usersRepo.manager.transaction(async (manager) => {
        await manager.save(user);
        await manager.insert(UserIdentity, {
          provider: TIdentityProvider.GOOGLE,
          subject: sub,
          userId: user.userId,
        });
      });
    } catch (error) {
      throw conflictOf(error) ?? error;
    }
    return user;
  }

  /** A nickname from the email, with 4 random digits if it is taken. */
  private async freeNickname(email: string): Promise<string> {
    const nickname = nicknameFromEmail(email);
    return (await this.usersRepo.existsBy({ nickname }))
      ? `${nickname}${randomInt(1000, 10000)}`
      : nickname;
  }

  /** The active user with this nickname, or email if it has an @, with its password. */
  private findWithPassword(identifier: string): Promise<User | null> {
    const byEmail = identifier.includes('@');
    return this.usersRepo
      .createQueryBuilder('user')
      .addSelect(['user.passwordSeed', 'user.passwordHash'])
      .where(byEmail ? 'user.email = :value' : 'user.nickname = :value', {
        value: byEmail ? identifier.toLowerCase() : identifier,
      })
      .getOne();
  }
}
