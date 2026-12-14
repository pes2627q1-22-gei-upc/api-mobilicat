import { Body, Controller, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { AuthParticipant } from '../moderation/decorators/auth-participant.decorator';
import { CreateOccupancyReportDto } from './dto/create-occupancy-report.dto';
import { OccupancyEstimateDto } from './dto/occupancy-estimate.dto';
import { OccupancyReportErrorCode } from './enums/occupancy-report-error-code.enum';
import {
  MIN_REPORT_INTERVAL_MS,
  OCCUPANCY_WINDOW_MS,
} from './occupancy.constants';
import { OccupancyService } from './occupancy.service';

const minutes = (ms: number): number => ms / 60_000;

@ApiTags('occupancy')
@Controller('occupancy-reports')
export class OccupancyController {
  constructor(private readonly occupancyService: OccupancyService) {}

  @Post()
  @AuthParticipant()
  @ApiOperation({
    summary: 'Report how full a vehicle or a line is',
    description:
      'With a journeyId the report is about that trip; without it, about ' +
      'the line. Returns the new estimate, from the reports of the last ' +
      `${minutes(OCCUPANCY_WINDOW_MS)} min: the latest of each user, the ` +
      'newer ones weighing more. That of a trip only takes its own reports; ' +
      'that of a line, the ones of its trips too.',
  })
  @ApiCreatedResponse({ type: OccupancyEstimateDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiNotFoundResponse({
    description:
      'The agency has no such line or stop, or the line has no such trip ' +
      'around now',
  })
  @ApiTooManyRequestsResponse({
    description:
      'The user reported the same trip or line in the last ' +
      `${minutes(MIN_REPORT_INTERVAL_MS)} min (errorCode: ${OccupancyReportErrorCode.RATE_LIMITED})`,
  })
  @ApiServiceUnavailableResponse({
    description: 'OTP, which knows the trips, is not reachable',
  })
  report(
    @AuthUser('userId') userId: string,
    @Body() dto: CreateOccupancyReportDto,
  ): Promise<OccupancyEstimateDto> {
    return this.occupancyService.report(userId, dto);
  }
}
