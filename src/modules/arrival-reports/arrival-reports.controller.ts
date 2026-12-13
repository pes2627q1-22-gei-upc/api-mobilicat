import { Body, Controller, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { AuthParticipant } from '../moderation/decorators/auth-participant.decorator';
import { ArrivalReportsService } from './arrival-reports.service';
import { ArrivalReportResponseDto } from './dto/arrival-report-response.dto';
import { CreateArrivalReportDto } from './dto/create-arrival-report.dto';
import { ArrivalReportErrorCode } from './enums/arrival-report-error-code.enum';

@ApiTags('arrival-reports')
@Controller('arrival-reports')
export class ArrivalReportsController {
  constructor(private readonly reportsService: ArrivalReportsService) {}

  @Post()
  @AuthParticipant()
  @ApiOperation({
    summary: 'Report an arrival',
    description:
      'Says that a vehicle of the line has just arrived at the stop. The ' +
      'API ties it to the trip it most likely was and, once the call has ' +
      'enough reports, OTP gets the delay (within ~1 min) for /departures ' +
      'and /routes. Only for operators without official realtime ' +
      '(generalitat for now).',
  })
  @ApiCreatedResponse({ type: ArrivalReportResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiNotFoundResponse({ description: 'No line or stop with that id' })
  @ApiConflictResponse({
    description: `The user already reported that vehicle at that stop (errorCode: ${ArrivalReportErrorCode.ALREADY_REPORTED})`,
  })
  @ApiUnprocessableEntityResponse({
    description:
      `The line does not call at the stop (${ArrivalReportErrorCode.ROUTE_NOT_AT_STOP}), ` +
      `the operator is not covered (${ArrivalReportErrorCode.AGENCY_NOT_SUPPORTED}), ` +
      `or no vehicle was expected around now (${ArrivalReportErrorCode.NO_MATCHING_TRIP})`,
  })
  @ApiTooManyRequestsResponse({
    description: `Too many reports (errorCode: ${ArrivalReportErrorCode.RATE_LIMITED})`,
  })
  @ApiServiceUnavailableResponse({ description: 'OTP is not reachable' })
  create(
    @AuthUser('userId') userId: string,
    @Body() dto: CreateArrivalReportDto,
  ): Promise<ArrivalReportResponseDto> {
    return this.reportsService.create(userId, dto);
  }
}
