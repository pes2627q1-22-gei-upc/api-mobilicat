import { Body, Controller, Get, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { BlocksService } from './blocks.service';
import { AuthParticipant } from './decorators/auth-participant.decorator';
import { CreateAppealDto } from './dto/create-appeal.dto';
import { CreateReportDto } from './dto/create-report.dto';
import {
  BlockAppealResponseDto,
  ModerationStatusResponseDto,
} from './dto/moderation-status-response.dto';
import { ReportCreatedResponseDto } from './dto/report-created-response.dto';
import { ReportsService } from './reports.service';

@ApiTags('moderation')
@Controller()
export class ModerationController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly blocksService: BlocksService,
  ) {}

  @Post('reports')
  @AuthParticipant()
  @ApiOperation({
    summary: 'Report some content',
    description:
      'Reports a chat message or an incident to the administrators. Once ' +
      'per user and content, and never your own.',
  })
  @ApiCreatedResponse({ type: ReportCreatedResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiNotFoundResponse({ description: 'No message or incident with that id' })
  @ApiConflictResponse({ description: 'Already reported by the caller' })
  report(
    @AuthUser('userId') userId: string,
    @Body() dto: CreateReportDto,
  ): Promise<ReportCreatedResponseDto> {
    return this.reportsService.create(userId, dto);
  }

  @Get('me/moderation')
  @Auth()
  @ApiOperation({
    summary: 'Whether my account is blocked',
    description: 'With the last request to lift the block, if there is one.',
  })
  @ApiOkResponse({ type: ModerationStatusResponseDto })
  status(
    @AuthUser('userId') userId: string,
  ): Promise<ModerationStatusResponseDto> {
    return this.blocksService.status(userId);
  }

  // @Auth(), not @AuthParticipant(): it is for blocked accounts
  @Post('me/block-appeal')
  @Auth()
  @ApiOperation({
    summary: 'Ask to be unblocked',
    description:
      'An administrator answers it. One at a time: after a refusal, another ' +
      'can be sent.',
  })
  @ApiCreatedResponse({ type: BlockAppealResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiConflictResponse({
    description: 'Already waiting for an answer, or not blocked',
  })
  appeal(
    @AuthUser('userId') userId: string,
    @Body() dto: CreateAppealDto,
  ): Promise<BlockAppealResponseDto> {
    return this.blocksService.appeal(userId, dto.message);
  }
}
