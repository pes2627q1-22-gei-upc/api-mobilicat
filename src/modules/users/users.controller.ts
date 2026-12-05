import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ParseCanonicalUuidPipe } from '../../common/pipes/parse-canonical-uuid.pipe';
import { Auth } from '../auth/decorators/auth.decorator';
import { PublicUserResponseDto } from './dto/public-user-response.dto';
import { UsersService } from './users.service';

/** Other users, as anyone signed in sees them. The own account is at /me. */
@ApiTags('users')
@Controller('users')
@Auth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get(':userId')
  @ApiOperation({
    summary: 'A user',
    description: 'The public profile of a user: never their email.',
  })
  @ApiOkResponse({ type: PublicUserResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'No user with that id, or deleted' })
  findOne(
    @Param('userId', ParseCanonicalUuidPipe) userId: string,
  ): Promise<PublicUserResponseDto> {
    return this.usersService.findPublic(userId);
  }
}
