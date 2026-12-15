import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { ParseCanonicalUuidPipe } from '../../common/pipes/parse-canonical-uuid.pipe';
import { Auth } from '../auth/decorators/auth.decorator';
import { PublicUserResponseDto } from './dto/public-user-response.dto';
import { ReputationService } from './reputation.service';
import { UserAvatarService } from './user-avatar.service';
import { AVATAR_CONTENT_TYPES } from './users.constants';
import { UsersService } from './users.service';

/** Other users, as anyone signed in sees them. The own account is at /me. */
@ApiTags('users')
@Controller('users')
@Auth()
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly avatarService: UserAvatarService,
    private readonly reputationService: ReputationService,
  ) {}

  @Get(':userId')
  @ApiOperation({
    summary: 'A user',
    description:
      'The public profile of a user, with their bio, birth date and ' +
      'reputation: never their email.',
  })
  @ApiOkResponse({ type: PublicUserResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'No user with that id, or deleted' })
  async findOne(
    @Param('userId', ParseCanonicalUuidPipe) userId: string,
  ): Promise<PublicUserResponseDto> {
    const [user, reputation] = await Promise.all([
      this.usersService.findPublic(userId),
      this.reputationService.find(userId),
    ]);
    return { ...user, reputation };
  }

  @Get(':userId/avatar')
  // Changed with PUT /me/avatar at any time: check before using a copy
  @Header('Cache-Control', 'private, no-cache')
  @ApiOperation({
    summary: 'The profile picture of a user',
    description: 'The image itself, with its type as Content-Type.',
  })
  @ApiProduces(...AVATAR_CONTENT_TYPES)
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({
    description: 'No user with that id, deleted, or without a picture',
  })
  async findAvatar(
    @Param('userId', ParseCanonicalUuidPipe) userId: string,
  ): Promise<StreamableFile> {
    const avatar = await this.avatarService.find(userId);
    if (!avatar) {
      throw new NotFoundException(`User ${userId} has no picture`);
    }
    return new StreamableFile(avatar.image, {
      type: avatar.contentType,
      length: avatar.image.length,
    });
  }
}
