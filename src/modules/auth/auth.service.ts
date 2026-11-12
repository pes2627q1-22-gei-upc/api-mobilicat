import { TokenService, type TokenPair } from '@nestjs/authentication';
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { QueryFailedError, Repository } from 'typeorm';
import { User } from '../../database/entities/user/user.entity';
import { AuthResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { TokensResponseDto } from './dto/tokens-response.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { AuthMethod } from './enums/auth-method.enum';
import { PasswordService } from './password.service';

const PG_UNIQUE_VIOLATION = '23505';

// Unique indexes of users (among active accounts), by the field they guard
const UNIQUE_FIELDS: Record<string, string> = {
  uq_users_nickname: 'Nickname',
  uq_users_email: 'Email',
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
function conflictOf(error: unknown): ConflictException | undefined {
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
   * method (a password now, external providers later) ends here.
   */
  async signIn(user: User, method: AuthMethod): Promise<AuthResponseDto> {
    const tokens = await this.tokens.issue(user.userId, { method });
    return Object.assign(toTokensResponse(tokens), {
      user: toUserResponse(user),
    });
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
