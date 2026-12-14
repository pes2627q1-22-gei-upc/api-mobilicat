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
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { Auth } from '../auth/decorators/auth.decorator';
import { ConnectGoogleCalendarDto } from './dto/connect-google-calendar.dto';
import { GoogleCalendarStatusDto } from './dto/google-calendar-status.dto';
import { GoogleCalendarService } from './google-calendar.service';

@ApiTags('scheduled-trips')
@Controller('me/google-calendar')
@Auth()
export class GoogleCalendarController {
  constructor(private readonly googleCalendar: GoogleCalendarService) {}

  @Get()
  @ApiOperation({ summary: 'Whether my Google Calendar is connected' })
  @ApiOkResponse({ type: GoogleCalendarStatusDto })
  status(@AuthUser('userId') userId: string): Promise<GoogleCalendarStatusDto> {
    return this.googleCalendar.status(userId);
  }

  @Put()
  @ApiOperation({
    summary: 'Connect my Google Calendar',
    description:
      'From then on, the scheduled trips with `syncToGoogle` are copied to ' +
      'the main calendar of the Google account, those already saved too. ' +
      'Connecting again replaces the account.',
  })
  @ApiOkResponse({ type: GoogleCalendarStatusDto })
  @ApiBadRequestResponse({
    description: 'Invalid or used code, or one without offline access',
  })
  @ApiForbiddenResponse({
    description: 'The user did not give access to the calendar',
  })
  @ApiServiceUnavailableResponse({
    description: 'Google is not configured or does not answer',
  })
  connect(
    @AuthUser('userId') userId: string,
    @Body() dto: ConnectGoogleCalendarDto,
  ): Promise<GoogleCalendarStatusDto> {
    return this.googleCalendar.connect(userId, dto);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Disconnect my Google Calendar',
    description:
      'Deletes our permission and sets `syncToGoogle` to false in every ' +
      'trip. The events already in Google stay there.',
  })
  @ApiNoContentResponse()
  disconnect(@AuthUser('userId') userId: string): Promise<void> {
    return this.googleCalendar.disconnect(userId);
  }
}
