import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Patch,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiUnsupportedMediaTypeResponse,
} from '@nestjs/swagger';
import { User } from '../../database/entities/user/user.entity';
import { toUserResponse } from '../auth/auth.service';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { MyAccountResponseDto } from './dto/my-account-response.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { UserDataExportDto } from './dto/user-data-export.dto';
import { ReputationService } from './reputation.service';
import { UserAvatarService } from './user-avatar.service';
import { UserDataExportService } from './user-data-export.service';
import { AVATAR_CONTENT_TYPES, AVATAR_MAX_BYTES } from './users.constants';
import { UsersService } from './users.service';

/** The account of the user who makes the request. */
@ApiTags('users')
@Controller('me')
@Auth()
export class MeController {
  constructor(
    private readonly usersService: UsersService,
    private readonly exportService: UserDataExportService,
    private readonly avatarService: UserAvatarService,
    private readonly reputationService: ReputationService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My account' })
  @ApiOkResponse({ type: MyAccountResponseDto })
  async get(@AuthUser() user: User): Promise<MyAccountResponseDto> {
    return Object.assign(toUserResponse(user), {
      reputation: await this.reputationService.find(user.userId),
    });
  }

  @Patch()
  @ApiOperation({
    summary: 'Edit my account',
    description:
      'Changes only the fields sent; the rest stay as they are. Returns ' +
      'the whole account.',
  })
  @ApiOkResponse({ type: MyAccountResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiConflictResponse({ description: 'Nickname or email already in use' })
  async update(
    @AuthUser('userId') userId: string,
    @Body() dto: UpdateMeDto,
  ): Promise<MyAccountResponseDto> {
    const account = await this.usersService.update(userId, dto);
    return Object.assign(account, {
      reputation: await this.reputationService.find(userId),
    });
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete my account',
    description:
      'Deletes the account and signs it out on every device. Its nickname ' +
      'and email become free for a new account.',
  })
  @ApiNoContentResponse({ description: 'Deleted' })
  remove(@AuthUser('userId') userId: string): Promise<void> {
    return this.usersService.remove(userId);
  }

  @Put('avatar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Set my profile picture',
    description:
      'The body is the image itself, not a form: JPEG, PNG or WebP, up to ' +
      `${AVATAR_MAX_BYTES / 1024} KiB. Replaces the picture the user had. ` +
      'Anyone signed in sees it at GET /users/{userId}/avatar.',
  })
  @ApiConsumes(...AVATAR_CONTENT_TYPES)
  @ApiBody({ schema: { type: 'string', format: 'binary' } })
  @ApiNoContentResponse({ description: 'Saved' })
  @ApiBadRequestResponse({
    description: 'Empty body, or not an image of the type it claims',
  })
  @ApiPayloadTooLargeResponse({ description: 'Image too large' })
  @ApiUnsupportedMediaTypeResponse({ description: 'Not JPEG, PNG or WebP' })
  setAvatar(
    @AuthUser('userId') userId: string,
    @Headers('content-type') contentType: string | undefined,
    // A Buffer for image types (setup-app.ts); ValidationPipe skips Buffers
    @Body() image: Buffer,
  ): Promise<void> {
    return this.avatarService.set(userId, contentType, image);
  }

  @Delete('avatar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove my profile picture',
    description: 'Also a 204 if the user had none.',
  })
  @ApiNoContentResponse({ description: 'Removed' })
  removeAvatar(@AuthUser('userId') userId: string): Promise<void> {
    return this.avatarService.remove(userId);
  }

  @Get('export-data')
  @ApiOperation({
    summary: 'Export my data',
    description:
      'Every personal datum kept about the user, as JSON. Passwords and ' +
      'tokens are left out.',
  })
  @ApiOkResponse({ type: UserDataExportDto })
  exportData(@AuthUser() user: User): Promise<UserDataExportDto> {
    return this.exportService.export(user);
  }
}
