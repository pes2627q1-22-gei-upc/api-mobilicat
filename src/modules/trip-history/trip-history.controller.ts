import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { RecordTripDto } from './dto/record-trip.dto';
import { TRIP_HISTORY_DAYS } from './trip-history.constants';
import { TripHistoryService } from './trip-history.service';

@ApiTags('recommendations')
@Controller('me/trip-history')
@Auth()
export class TripHistoryController {
  constructor(private readonly tripHistory: TripHistoryService) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Save a trip I searched or started',
    description:
      'The trips the user repeats become their recommendations. Each one is ' +
      `kept for ${TRIP_HISTORY_DAYS} days. Nothing is saved, also with a ` +
      '204, if the user has the recommendations off ' +
      '(`recommendationsEnabled` in `/me/preferences`).',
  })
  @ApiNoContentResponse({ description: 'Saved, or recommendations off' })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  record(
    @AuthUser('userId') userId: string,
    @Body() dto: RecordTripDto,
  ): Promise<void> {
    return this.tripHistory.record(userId, dto);
  }
}
