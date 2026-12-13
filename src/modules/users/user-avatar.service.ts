import {
  BadRequestException,
  Injectable,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserAvatar } from '../../database/entities/user/user-avatar.entity';
import { avatarContentTypeOf, imageTypeOf } from './helpers/image-type.helper';
import { AVATAR_CONTENT_TYPES } from './users.constants';

/** The profile pictures of the users. */
@Injectable()
export class UserAvatarService {
  constructor(
    @InjectRepository(UserAvatar)
    private readonly avatarsRepo: Repository<UserAvatar>,
  ) {}

  /**
   * Saves the picture of a user, replacing the one they had. `image` is the
   * raw request body: a Buffer only for the content types of
   * AVATAR_CONTENT_TYPES (see setup-app.ts). 415 for another content type,
   * 400 for an empty body or one that is not an image of the type it claims.
   */
  async set(
    userId: string,
    contentType: string | undefined,
    image: unknown,
  ): Promise<void> {
    const type = avatarContentTypeOf(contentType);
    if (!type) {
      throw new UnsupportedMediaTypeException(
        `Content-Type must be ${AVATAR_CONTENT_TYPES.join(', ')}`,
      );
    }
    if (!Buffer.isBuffer(image) || image.length === 0) {
      throw new BadRequestException('The body must be the image');
    }
    if (imageTypeOf(image) !== type) {
      throw new BadRequestException(`The body is not an image of type ${type}`);
    }
    await this.avatarsRepo.upsert(
      { userId, contentType: type, image, updatedAt: new Date() },
      ['userId'],
    );
  }

  /** Removes the picture of a user, if they had one. */
  async remove(userId: string): Promise<void> {
    await this.avatarsRepo.delete({ userId });
  }

  /**
   * The picture of a user, or null if they have none. Deleting an account
   * deletes its picture, so a deleted user has none.
   */
  find(userId: string): Promise<UserAvatar | null> {
    return this.avatarsRepo.findOneBy({ userId });
  }
}
