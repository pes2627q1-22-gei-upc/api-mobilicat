import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { ActiveRouteService } from './active-route.service';
import { ActiveRouteResponseDto } from './dto/active-route-response.dto';
import { StartActiveRouteDto } from './dto/start-active-route.dto';

@ApiTags('active-route')
@Controller('me/active-route')
@Auth()
export class ActiveRouteController {
  constructor(private readonly activeRoute: ActiveRouteService) {}

  @Put()
  @ApiOperation({
    summary: 'Start a route',
    description:
      'Follows a route of `GET /routes` until it is finished or one hour ' +
      'after its arrival, and tells the user with a push notification when ' +
      'something affects it. It replaces the one the user had, if any. What ' +
      'already affected it when it started is returned, not notified.',
  })
  @ApiOkResponse({ type: ActiveRouteResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  start(
    @AuthUser('userId') userId: string,
    @Body() dto: StartActiveRouteDto,
  ): Promise<ActiveRouteResponseDto> {
    return this.activeRoute.start(userId, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'My active route',
    description: 'With what affects it, checked every minute.',
  })
  @ApiOkResponse({ type: ActiveRouteResponseDto })
  @ApiNotFoundResponse({ description: 'The user is not making any route' })
  find(@AuthUser('userId') userId: string): Promise<ActiveRouteResponseDto> {
    return this.activeRoute.find(userId);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Finish my active route',
    description: 'Also a 204 if there was none.',
  })
  @ApiNoContentResponse({ description: 'Finished' })
  finish(@AuthUser('userId') userId: string): Promise<void> {
    return this.activeRoute.finish(userId);
  }
}
