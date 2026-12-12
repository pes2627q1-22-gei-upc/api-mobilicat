import { ApiProperty } from '@nestjs/swagger';
import {
  TAppealStatus,
  TDataSource,
  TIncident,
  TIncidentValidation,
  TReportReason,
  TReportStatus,
  TReportTarget,
  TRole,
} from '../../../database/enums';
import { IncidentStatus } from '../../incidents/enums/incident-status.enum';
import { RestrictionResponseDto } from '../../moderation/dto/moderation-status-response.dto';

export class AdminSummaryResponseDto {
  @ApiProperty({ description: 'Reported contents waiting for a decision' })
  pendingReports: number;

  @ApiProperty({ description: 'Requests to be unblocked without an answer' })
  pendingAppeals: number;

  @ApiProperty({ description: 'Accounts blocked now' })
  blockedUsers: number;

  @ApiProperty({ description: 'Incidents happening now' })
  activeIncidents: number;
}

/** A user named in another row of the panel. */
export class AdminUserRefDto {
  @ApiProperty({ format: 'uuid' })
  userId: string;

  @ApiProperty()
  nickname: string;

  @ApiProperty()
  preferredName: string;

  @ApiProperty({ enum: TRole, enumName: 'TRole' })
  role: TRole;

  @ApiProperty({ description: 'Blocked now' })
  blocked: boolean;
}

export class AdminReportDto {
  @ApiProperty({ format: 'uuid' })
  reportId: string;

  @ApiProperty({ enum: TReportReason, enumName: 'TReportReason' })
  reason: TReportReason;

  @ApiProperty({ type: String, nullable: true })
  comment: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Nickname of who reported it. Null: account deleted',
  })
  reporter: string | null;
}

export class AdminReportedContentDto {
  @ApiProperty({ enum: TReportTarget, enumName: 'TReportTarget' })
  targetType: TReportTarget;

  @ApiProperty({ format: 'uuid' })
  targetId: string;

  @ApiProperty({ description: 'What it said when it was first reported' })
  content: string;

  @ApiProperty({ description: 'False if it is no longer in the app' })
  exists: boolean;

  @ApiProperty({
    type: AdminUserRefDto,
    nullable: true,
    description: 'Null: without a user, or account deleted',
  })
  author: AdminUserRefDto | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Name of the line of the chat or of the incident',
  })
  line: string | null;

  @ApiProperty({ enum: TReportStatus, enumName: 'TReportStatus' })
  status: TReportStatus;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Null while it is pending',
  })
  resolvedAt: Date | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Nickname of the administrator who decided',
  })
  resolvedBy: string | null;

  @ApiProperty({
    type: AdminReportDto,
    isArray: true,
    description: 'Every report of this content, the latest first',
  })
  reports: AdminReportDto[];
}

export class AdminReportsPageDto {
  @ApiProperty({ type: AdminReportedContentDto, isArray: true })
  items: AdminReportedContentDto[];

  @ApiProperty({ description: 'In every page' })
  total: number;
}

export class AdminUserDto {
  @ApiProperty({ format: 'uuid' })
  userId: string;

  @ApiProperty()
  nickname: string;

  @ApiProperty()
  preferredName: string;

  @ApiProperty({ format: 'email' })
  email: string;

  @ApiProperty({ enum: TRole, enumName: 'TRole' })
  role: TRole;

  @ApiProperty({
    type: RestrictionResponseDto,
    nullable: true,
    description: 'The block in force now, or null',
  })
  restriction: RestrictionResponseDto | null;

  @ApiProperty({
    description: 'Contents of the user that an administrator removed',
  })
  removedContents: number;
}

export class AdminUsersPageDto {
  @ApiProperty({ type: AdminUserDto, isArray: true })
  items: AdminUserDto[];

  @ApiProperty({ description: 'In every page' })
  total: number;
}

export class AdminAppealDto {
  @ApiProperty({ format: 'uuid' })
  appealId: string;

  @ApiProperty({ enum: TAppealStatus, enumName: 'TAppealStatus' })
  status: TAppealStatus;

  @ApiProperty()
  message: string;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ type: String, nullable: true })
  resolution: string | null;

  @ApiProperty({ type: AdminUserRefDto })
  user: AdminUserRefDto;

  @ApiProperty({
    type: RestrictionResponseDto,
    description: 'The block it asks to lift',
  })
  restriction: RestrictionResponseDto;
}

export class AdminAppealsPageDto {
  @ApiProperty({ type: AdminAppealDto, isArray: true })
  items: AdminAppealDto[];

  @ApiProperty({ description: 'In every page' })
  total: number;
}

export class AdminIncidentDto {
  @ApiProperty({ format: 'uuid' })
  incidentId: string;

  @ApiProperty({ enum: TIncident, enumName: 'TIncident' })
  type: TIncident;

  @ApiProperty({ enum: TDataSource, enumName: 'TDataSource' })
  source: TDataSource;

  @ApiProperty({ enum: IncidentStatus, enumName: 'IncidentStatus' })
  status: IncidentStatus;

  @ApiProperty({ enum: TIncidentValidation, enumName: 'TIncidentValidation' })
  validation: TIncidentValidation;

  @ApiProperty()
  description: string;

  @ApiProperty({ type: String, nullable: true })
  line: string | null;

  @ApiProperty({ type: String, nullable: true })
  stop: string | null;

  @ApiProperty({
    type: AdminUserRefDto,
    nullable: true,
    description: 'Null: official, or account deleted',
  })
  author: AdminUserRefDto | null;

  @ApiProperty({ format: 'date-time' })
  startsAt: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  endsAt: Date | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;
}

export class AdminIncidentsPageDto {
  @ApiProperty({ type: AdminIncidentDto, isArray: true })
  items: AdminIncidentDto[];

  @ApiProperty({ description: 'In every page' })
  total: number;
}
