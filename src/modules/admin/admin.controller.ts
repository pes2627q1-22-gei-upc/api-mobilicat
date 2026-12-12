import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ParseCanonicalUuidPipe } from '../../common/pipes/parse-canonical-uuid.pipe';
import { TReportStatus, TRole } from '../../database/enums';
import { AuthRoles } from '../auth/decorators/auth-roles.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { AdminIncidentsService } from './admin-incidents.service';
import { AdminReportsService } from './admin-reports.service';
import { AdminUsersService } from './admin-users.service';
import {
  BlockUserDto,
  ResolveAppealDto,
  ResolveReportsDto,
  ValidateIncidentDto,
} from './dto/admin-actions.dto';
import {
  AdminAppealsQueryDto,
  AdminIncidentsQueryDto,
  AdminReportsQueryDto,
  AdminUsersQueryDto,
} from './dto/admin-queries.dto';
import {
  AdminAppealsPageDto,
  AdminIncidentsPageDto,
  AdminReportsPageDto,
  AdminSummaryResponseDto,
  AdminUserDto,
  AdminUsersPageDto,
} from './dto/admin-responses.dto';

/** The administration panel (the app at /admin). Only for administrators. */
@ApiTags('admin')
@Controller('admin')
@AuthRoles(TRole.ADMIN)
export class AdminController {
  constructor(
    private readonly reports: AdminReportsService,
    private readonly users: AdminUsersService,
    private readonly incidents: AdminIncidentsService,
  ) {}

  @Get('summary')
  @ApiOperation({ summary: 'What is waiting for an administrator' })
  @ApiOkResponse({ type: AdminSummaryResponseDto })
  async summary(): Promise<AdminSummaryResponseDto> {
    const [pendingReports, pendingAppeals, blockedUsers, activeIncidents] =
      await Promise.all([
        this.reports.count(TReportStatus.PENDING),
        this.users.countPendingAppeals(),
        this.users.countBlocked(),
        this.incidents.countActive(),
      ]);
    return { pendingReports, pendingAppeals, blockedUsers, activeIncidents };
  }

  @Get('reports')
  @ApiOperation({
    summary: 'Reported contents',
    description: 'Each content once, with all its reports.',
  })
  @ApiOkResponse({ type: AdminReportsPageDto })
  findReports(
    @Query() query: AdminReportsQueryDto,
  ): Promise<AdminReportsPageDto> {
    return this.reports.findPage(query);
  }

  @Post('reports/resolve')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Decide the reports of a content',
    description:
      'REMOVE takes it out of the app (also out of the open chats) and KEEP ' +
      'leaves it. Closes every pending report of the content.',
  })
  @ApiNoContentResponse({ description: 'Decided' })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiNotFoundResponse({ description: 'No pending reports of this content' })
  resolveReports(
    @AuthUser('userId') adminId: string,
    @Body() dto: ResolveReportsDto,
  ): Promise<void> {
    return this.reports.resolve(adminId, dto);
  }

  @Get('users')
  @ApiOperation({ summary: 'Accounts' })
  @ApiOkResponse({ type: AdminUsersPageDto })
  findUsers(@Query() query: AdminUsersQueryDto): Promise<AdminUsersPageDto> {
    return this.users.findPage(query);
  }

  @Post('users/:userId/block')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Block an account',
    description:
      'It can no longer write in the chats, nor report incidents or ' +
      'content. The rest of the app works the same.',
  })
  @ApiOkResponse({ type: AdminUserDto })
  @ApiBadRequestResponse({ description: 'Invalid id or body' })
  @ApiNotFoundResponse({ description: 'No account with that id' })
  @ApiConflictResponse({ description: 'Already blocked' })
  blockUser(
    @AuthUser('userId') adminId: string,
    @Param('userId', ParseCanonicalUuidPipe) userId: string,
    @Body() dto: BlockUserDto,
  ): Promise<AdminUserDto> {
    return this.users.block(adminId, userId, dto);
  }

  @Delete('users/:userId/block')
  @ApiOperation({
    summary: 'Unblock an account',
    description: 'Its pending appeal, if it has one, is accepted.',
  })
  @ApiOkResponse({ type: AdminUserDto })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'No account with that id' })
  @ApiConflictResponse({ description: 'Not blocked' })
  unblockUser(
    @AuthUser('userId') adminId: string,
    @Param('userId', ParseCanonicalUuidPipe) userId: string,
  ): Promise<AdminUserDto> {
    return this.users.unblock(adminId, userId);
  }

  @Get('appeals')
  @ApiOperation({ summary: 'Requests to be unblocked' })
  @ApiOkResponse({ type: AdminAppealsPageDto })
  findAppeals(
    @Query() query: AdminAppealsQueryDto,
  ): Promise<AdminAppealsPageDto> {
    return this.users.findAppeals(query);
  }

  @Post('appeals/:appealId/resolve')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Answer a request to be unblocked',
    description: 'Accepting it unblocks the account.',
  })
  @ApiNoContentResponse({ description: 'Answered' })
  @ApiBadRequestResponse({ description: 'Invalid id or body' })
  @ApiNotFoundResponse({ description: 'No appeal with that id' })
  @ApiConflictResponse({ description: 'Already answered' })
  resolveAppeal(
    @AuthUser('userId') adminId: string,
    @Param('appealId', ParseCanonicalUuidPipe) appealId: string,
    @Body() dto: ResolveAppealDto,
  ): Promise<void> {
    return this.users.resolveAppeal(adminId, appealId, dto);
  }

  @Get('incidents')
  @ApiOperation({ summary: 'Incidents, with who reported them' })
  @ApiOkResponse({ type: AdminIncidentsPageDto })
  findIncidents(
    @Query() query: AdminIncidentsQueryDto,
  ): Promise<AdminIncidentsPageDto> {
    return this.incidents.findPage(query);
  }

  @Post('incidents/:incidentId/close')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Close an incident',
    description: 'Ends it now. It stays in the history.',
  })
  @ApiNoContentResponse({ description: 'Closed' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'No incident with that id' })
  @ApiConflictResponse({ description: 'It is not happening now' })
  closeIncident(
    @Param('incidentId', ParseCanonicalUuidPipe) incidentId: string,
  ): Promise<void> {
    return this.incidents.close(incidentId);
  }

  @Post('incidents/:incidentId/validation')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Confirm or dismiss an incident reported by a user',
    description:
      'A dismissed one is no longer shown in the app, and its pending ' +
      'reports are accepted. Confirming it dismisses its pending reports for ' +
      'false information. The decision can be changed later.',
  })
  @ApiNoContentResponse({ description: 'Decided' })
  @ApiBadRequestResponse({ description: 'Invalid id or body' })
  @ApiNotFoundResponse({ description: 'No incident with that id' })
  @ApiConflictResponse({ description: 'It is official' })
  validateIncident(
    @AuthUser('userId') adminId: string,
    @Param('incidentId', ParseCanonicalUuidPipe) incidentId: string,
    @Body() dto: ValidateIncidentDto,
  ): Promise<void> {
    return this.incidents.validate(adminId, incidentId, dto);
  }

  @Delete('incidents/:incidentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete an incident',
    description: 'For false or offensive ones: it does not stay anywhere.',
  })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'No incident with that id' })
  removeIncident(
    @AuthUser('userId') adminId: string,
    @Param('incidentId', ParseCanonicalUuidPipe) incidentId: string,
  ): Promise<void> {
    return this.incidents.remove(adminId, incidentId);
  }
}
