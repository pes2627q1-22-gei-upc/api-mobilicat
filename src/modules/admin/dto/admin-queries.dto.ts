import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import {
  TAppealStatus,
  TIncidentValidation,
  TReportStatus,
} from '../../../database/enums';
import { IncidentStatus } from '../../incidents/enums/incident-status.enum';
import { AdminPageQueryDto } from './admin-page-query.dto';

const SEARCH_MAX_LENGTH = 100;

export class AdminReportsQueryDto extends AdminPageQueryDto {
  @ApiPropertyOptional({
    enum: TReportStatus,
    enumName: 'TReportStatus',
    default: TReportStatus.PENDING,
  })
  @IsOptional()
  @IsEnum(TReportStatus)
  status: TReportStatus = TReportStatus.PENDING;
}

export class AdminAppealsQueryDto extends AdminPageQueryDto {
  @ApiPropertyOptional({
    enum: TAppealStatus,
    enumName: 'TAppealStatus',
    default: TAppealStatus.PENDING,
  })
  @IsOptional()
  @IsEnum(TAppealStatus)
  status: TAppealStatus = TAppealStatus.PENDING;
}

export class AdminUsersQueryDto extends AdminPageQueryDto {
  @ApiPropertyOptional({
    maxLength: SEARCH_MAX_LENGTH,
    description: 'Part of the nickname, the name or the email',
  })
  @IsOptional()
  @SanitizeText()
  @IsString()
  @MaxLength(SEARCH_MAX_LENGTH)
  search?: string;

  @ApiPropertyOptional({
    type: Boolean,
    default: false,
    description: 'Only the accounts blocked now',
  })
  @IsOptional()
  // Anything else is left for the validator
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  blocked: boolean = false;
}

export class AdminIncidentsQueryDto extends AdminPageQueryDto {
  @ApiPropertyOptional({
    enum: IncidentStatus,
    enumName: 'IncidentStatus',
    default: IncidentStatus.ACTIVE,
  })
  @IsOptional()
  @IsEnum(IncidentStatus)
  status: IncidentStatus = IncidentStatus.ACTIVE;

  @ApiPropertyOptional({
    enum: TIncidentValidation,
    enumName: 'TIncidentValidation',
    description:
      'Without it, all. With UNCONFIRMED, only the ones waiting for a ' +
      'review: official ones are not reviewed',
  })
  @IsOptional()
  @IsEnum(TIncidentValidation)
  validation?: TIncidentValidation;

  @ApiPropertyOptional({
    maxLength: SEARCH_MAX_LENGTH,
    description: 'Part of the description',
  })
  @IsOptional()
  @SanitizeText()
  @IsString()
  @MaxLength(SEARCH_MAX_LENGTH)
  search?: string;
}
