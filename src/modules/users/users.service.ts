import { TokenService } from '@nestjs/authentication';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { IsNull, Repository } from 'typeorm';
import { UserIdentity } from '../../database/entities/auth/user-identity.entity';
import { DeviceToken } from '../../database/entities/user/device-token.entity';
import { TripRecord } from '../../database/entities/user/trip-record.entity';
import { UserAvatar } from '../../database/entities/user/user-avatar.entity';
import { User } from '../../database/entities/user/user.entity';
import { conflictOf, toUserResponse } from '../auth/auth.service';
import { UserResponseDto } from '../auth/dto/user-response.dto';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
import { PublicUserResponseDto } from './dto/public-user-response.dto';
import { UpdateMeDto } from './dto/update-me.dto';

// The travel speeds are changed with PATCH /me/preferences
const EDITABLE_FIELDS = [
  'nickname',
  'email',
  'preferredName',
  'bio',
  'birthDate',
] as const satisfies readonly (keyof UpdateMeDto & keyof User)[];

type Changes = Partial<Pick<User, (typeof EDITABLE_FIELDS)[number]>>;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    private readonly tokens: TokenService,
    private readonly googleCalendar: GoogleCalendarService,
  ) {}

  /** The profile any signed-in user can see. 404 for a deleted account. */
  async findPublic(
    userId: string,
  ): Promise<Omit<PublicUserResponseDto, 'reputation'>> {
    // A soft-deleted user is not found
    const user = await this.usersRepo.findOneBy({ userId });
    if (!user) {
      throw userNotFound(userId);
    }
    return plainToInstance(PublicUserResponseDto, user, {
      excludeExtraneousValues: true,
    });
  }

  /**
   * Changes only the fields sent: 409 for a nickname or email in use. A null
   * bio or birth date removes it. An empty body is a read.
   */
  async update(userId: string, dto: UpdateMeDto): Promise<UserResponseDto> {
    const changes = Object.fromEntries(
      EDITABLE_FIELDS.filter((field) => dto[field] !== undefined).map(
        (field) => [field, dto[field]],
      ),
    ) as Changes;
    // One UPDATE of only the fields sent, not findOne + save: save writes back
    // every column of the copy it was given, undoing a concurrent edit
    if (Object.keys(changes).length > 0) {
      try {
        await this.usersRepo.update({ userId, deletedAt: IsNull() }, changes);
      } catch (error) {
        // The unique indexes also cover two requests at the same time
        throw conflictOf(error) ?? error;
      }
    }
    const user = await this.usersRepo.findOneBy({ userId });
    // Only if the account was deleted in the meantime
    if (!user) {
      throw userNotFound(userId);
    }
    return toUserResponse(user);
  }

  /**
   * Deletes the account (soft delete) and signs it out everywhere. Its
   * nickname and email become free, and its picture is removed.
   */
  async remove(userId: string): Promise<void> {
    await this.usersRepo.manager.transaction(async (manager) => {
      await manager.softDelete(User, { userId });
      // Otherwise signing up again with the same Google account is a 409:
      // the identity would still point at the deleted user
      await manager.delete(UserIdentity, { userId });
      // No more push notifications to the devices of a deleted account
      await manager.delete(DeviceToken, { userId });
      // Nobody can see it any more, so nothing to keep it for
      await manager.delete(UserAvatar, { userId });
      await manager.delete(TripRecord, { userId });
    });
    // Access tokens stop working already (JwtAuthProvider does not find the
    // user); this stops refreshing them
    await this.tokens.revokeAll(userId);
    // Nothing left to copy to their calendar
    await this.googleCalendar.forget(userId);
  }
}

function userNotFound(userId: string): NotFoundException {
  return new NotFoundException(`User ${userId} not found`);
}
