import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { CreateScheduledTripDto } from './dto/create-scheduled-trip.dto';
import { ScheduledTripResponseDto } from './dto/scheduled-trip-response.dto';
import { UpdateScheduledTripDto } from './dto/update-scheduled-trip.dto';
import { ScheduledTripsService } from './scheduled-trips.service';

@ApiTags('scheduled-trips')
@Controller('me/scheduled-trips')
@Auth()
export class ScheduledTripsController {
  constructor(private readonly scheduledTripsService: ScheduledTripsService) {}

  @Get()
  @ApiOperation({
    summary: 'My scheduled trips',
    description:
      'Every trip in the calendar of the user, by start date and time. A ' +
      'weekly trip comes once, with its rule: the app works out its days.',
  })
  @ApiOkResponse({ type: ScheduledTripResponseDto, isArray: true })
  findAll(
    @AuthUser('userId') userId: string,
  ): Promise<ScheduledTripResponseDto[]> {
    return this.scheduledTripsService.findAll(userId);
  }

  @Post()
  @ApiOperation({
    summary: 'Schedule a trip',
    description: 'On a single day, or every week on some days.',
  })
  @ApiCreatedResponse({ type: ScheduledTripResponseDto })
  @ApiBadRequestResponse({
    description: 'Invalid body, or a `WEEKLY` trip without weekdays',
  })
  @ApiNotFoundResponse({ description: 'The saved route is not of the user' })
  create(
    @AuthUser('userId') userId: string,
    @Body() dto: CreateScheduledTripDto,
  ): Promise<ScheduledTripResponseDto> {
    return this.scheduledTripsService.create(userId, dto);
  }

  @Patch(':scheduledTripId')
  @ApiOperation({
    summary: 'Edit a scheduled trip',
    description:
      'Changes only the fields sent. Null clears `favouriteRouteId`, ' +
      '`alertMinutesBefore` and `durationMinutes`. `origin` and ' +
      '`destination` are replaced as a whole.',
  })
  @ApiOkResponse({ type: ScheduledTripResponseDto })
  @ApiBadRequestResponse({
    description: 'Invalid body, or a `WEEKLY` trip left without weekdays',
  })
  @ApiNotFoundResponse({
    description: 'The trip or the saved route is not of the user',
  })
  update(
    @AuthUser('userId') userId: string,
    @Param('scheduledTripId', ParseUUIDPipe) scheduledTripId: string,
    @Body() dto: UpdateScheduledTripDto,
  ): Promise<ScheduledTripResponseDto> {
    return this.scheduledTripsService.update(userId, scheduledTripId, dto);
  }

  @Delete(':scheduledTripId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a scheduled trip' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'The trip is not of the user' })
  remove(
    @AuthUser('userId') userId: string,
    @Param('scheduledTripId', ParseUUIDPipe) scheduledTripId: string,
  ): Promise<void> {
    return this.scheduledTripsService.remove(userId, scheduledTripId);
  }
}
