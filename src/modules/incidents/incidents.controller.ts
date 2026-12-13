import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ParseCanonicalUuidPipe } from '../../common/pipes/parse-canonical-uuid.pipe';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { AuthParticipant } from '../moderation/decorators/auth-participant.decorator';
import { CreateIncidentDto } from './dto/create-incident.dto';
import { IncidentResponseDto } from './dto/incident-response.dto';
import { IncidentVotesResponseDto } from './dto/incident-votes-response.dto';
import { ListIncidentsQueryDto } from './dto/list-incidents-query.dto';
import { UpdateIncidentDto } from './dto/update-incident.dto';
import { VoteIncidentDto } from './dto/vote-incident.dto';
import { IncidentVotesService } from './incident-votes.service';
import { IncidentsService } from './incidents.service';

const ID = 'incidentId';

@ApiTags('incidents')
@Controller()
export class IncidentsController {
  constructor(
    private readonly incidentsService: IncidentsService,
    private readonly votesService: IncidentVotesService,
  ) {}

  @Get('incidents')
  @Auth({ optional: true })
  @ApiOperation({
    summary: 'Incidents',
    description:
      'Incidents happening now, or in the state of `status`, the latest ' +
      'first. Filter by line or stop for their sheets. Public: with a ' +
      'token, `isMine` marks the ones of the caller and `votes.myVote` is ' +
      'its vote.',
  })
  @ApiOkResponse({ type: IncidentResponseDto, isArray: true })
  @ApiBadRequestResponse({ description: 'Invalid filters' })
  findAll(
    @Query() query: ListIncidentsQueryDto,
    @AuthUser('userId') userId: string | null,
  ): Promise<IncidentResponseDto[]> {
    return this.incidentsService.findAll(query, userId);
  }

  @Get('me/incidents')
  @Auth()
  @ApiOperation({
    summary: 'My incidents',
    description: 'Incidents the user reported, in any state.',
  })
  @ApiOkResponse({ type: IncidentResponseDto, isArray: true })
  findMine(@AuthUser('userId') userId: string): Promise<IncidentResponseDto[]> {
    return this.incidentsService.findMine(userId);
  }

  @Get(`incidents/:${ID}`)
  @Auth({ optional: true })
  @ApiOperation({ summary: 'An incident' })
  @ApiOkResponse({ type: IncidentResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'No incident with that id' })
  findOne(
    @Param(ID, ParseCanonicalUuidPipe) incidentId: string,
    @AuthUser('userId') userId: string | null,
  ): Promise<IncidentResponseDto> {
    return this.incidentsService.findOne(incidentId, userId);
  }

  @Post('incidents')
  @AuthParticipant()
  @ApiOperation({
    summary: 'Report an incident',
    description:
      'Reports an incident on a line, a stop or both. It lasts 2 h unless ' +
      '`endsAt` says otherwise, and at most 24 h.',
  })
  @ApiCreatedResponse({ type: IncidentResponseDto })
  @ApiBadRequestResponse({
    description:
      'Invalid body, dates out of limits, or a line and a stop of ' +
      'different operators',
  })
  @ApiNotFoundResponse({ description: 'No line or stop with that id' })
  create(
    @AuthUser('userId') userId: string,
    @Body() dto: CreateIncidentDto,
  ): Promise<IncidentResponseDto> {
    return this.incidentsService.create(userId, dto);
  }

  @Patch(`incidents/:${ID}`)
  @AuthParticipant()
  @ApiOperation({
    summary: 'Edit my incident',
    description: 'Changes its type, description and/or end, before it ends.',
  })
  @ApiOkResponse({ type: IncidentResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id, body or end' })
  @ApiForbiddenResponse({
    description: 'Not reported by the caller, or blocked account',
  })
  @ApiNotFoundResponse({ description: 'No incident with that id' })
  @ApiConflictResponse({ description: 'The incident has already ended' })
  update(
    @AuthUser('userId') userId: string,
    @Param(ID, ParseCanonicalUuidPipe) incidentId: string,
    @Body() dto: UpdateIncidentDto,
  ): Promise<IncidentResponseDto> {
    return this.incidentsService.update(userId, incidentId, dto);
  }

  @Delete(`incidents/:${ID}`)
  @Auth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Close my incident',
    description:
      'Ends it now. One that has not started yet is deleted instead.',
  })
  @ApiNoContentResponse({ description: 'Closed' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiForbiddenResponse({ description: 'Not reported by the caller' })
  @ApiNotFoundResponse({ description: 'No incident with that id' })
  @ApiConflictResponse({ description: 'The incident has already ended' })
  close(
    @AuthUser('userId') userId: string,
    @Param(ID, ParseCanonicalUuidPipe) incidentId: string,
  ): Promise<void> {
    return this.incidentsService.close(userId, incidentId);
  }

  @Put(`incidents/:${ID}/vote`)
  @AuthParticipant()
  @ApiOperation({
    summary: 'Vote an incident',
    description:
      'Says whether an incident someone else reported is useful. Each user ' +
      'has one vote: voting again changes it. Returns the new count.',
  })
  @ApiOkResponse({ type: IncidentVotesResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id or vote' })
  @ApiForbiddenResponse({
    description: 'Reported by the caller, official, or blocked account',
  })
  @ApiNotFoundResponse({ description: 'No incident with that id' })
  vote(
    @AuthUser('userId') userId: string,
    @Param(ID, ParseCanonicalUuidPipe) incidentId: string,
    @Body() dto: VoteIncidentDto,
  ): Promise<IncidentVotesResponseDto> {
    return this.votesService.vote(userId, incidentId, dto.vote);
  }

  @Delete(`incidents/:${ID}/vote`)
  @Auth()
  @ApiOperation({
    summary: 'Remove my vote',
    description: 'Returns the new count. Also a 200 if there was no vote.',
  })
  @ApiOkResponse({ type: IncidentVotesResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'No incident with that id' })
  removeVote(
    @AuthUser('userId') userId: string,
    @Param(ID, ParseCanonicalUuidPipe) incidentId: string,
  ): Promise<IncidentVotesResponseDto> {
    return this.votesService.remove(userId, incidentId);
  }
}
