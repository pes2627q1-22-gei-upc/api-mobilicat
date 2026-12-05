import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { User } from '../../database/entities/user/user.entity';
import { toUserResponse } from '../auth/auth.service';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { UserResponseDto } from '../auth/dto/user-response.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { UserDataExportDto } from './dto/user-data-export.dto';
import { UserDataExportService } from './user-data-export.service';
import { UsersService } from './users.service';

/** The account of the user who makes the request. */
@ApiTags('users')
@Controller('me')
@Auth()
export class MeController {
  constructor(
    private readonly usersService: UsersService,
    private readonly exportService: UserDataExportService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My account' })
  @ApiOkResponse({ type: UserResponseDto })
  get(@AuthUser() user: User): UserResponseDto {
    return toUserResponse(user);
  }

  @Patch()
  @ApiOperation({
    summary: 'Edit my account',
    description:
      'Changes only the fields sent; the rest stay as they are. Returns ' +
      'the whole account.',
  })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiConflictResponse({ description: 'Nickname or email already in use' })
  update(
    @AuthUser('userId') userId: string,
    @Body() dto: UpdateMeDto,
  ): Promise<UserResponseDto> {
    return this.usersService.update(userId, dto);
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
