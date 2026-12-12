import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CanonicalUuid } from '../../../common/validation/canonical-uuid';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import { TIncidentValidation, TReportTarget } from '../../../database/enums';
import { ADMIN_TEXT_MAX_LENGTH } from '../admin.constants';
import { ReportDecision } from '../enums/report-decision.enum';

export class ResolveReportsDto {
  @ApiProperty({ enum: TReportTarget, enumName: 'TReportTarget' })
  @IsEnum(TReportTarget)
  targetType: TReportTarget;

  @ApiProperty({ format: 'uuid' })
  @CanonicalUuid()
  @IsUUID()
  targetId: string;

  @ApiProperty({ enum: ReportDecision, enumName: 'ReportDecision' })
  @IsEnum(ReportDecision)
  decision: ReportDecision;
}

const VALIDATION_DECISIONS = [
  TIncidentValidation.CONFIRMED,
  TIncidentValidation.DISMISSED,
] as const;

export class ValidateIncidentDto {
  @ApiProperty({
    enum: VALIDATION_DECISIONS,
    description: 'DISMISSED: it is not true, and the app stops showing it',
  })
  @IsIn(VALIDATION_DECISIONS)
  validation: (typeof VALIDATION_DECISIONS)[number];
}

export class BlockUserDto {
  @ApiPropertyOptional({
    maxLength: ADMIN_TEXT_MAX_LENGTH,
    description: 'The user sees it',
  })
  @IsOptional()
  @SanitizeText()
  @IsString()
  @MaxLength(ADMIN_TEXT_MAX_LENGTH)
  reason?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'In the future. Without it, until an administrator lifts it',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  blockedUntil?: string;
}

export class ResolveAppealDto {
  @ApiProperty({ description: 'Accepting it unblocks the account' })
  @IsBoolean()
  accept: boolean;

  @ApiPropertyOptional({
    maxLength: ADMIN_TEXT_MAX_LENGTH,
    description: 'Answer for the user',
  })
  @IsOptional()
  @SanitizeText()
  @IsString()
  @MaxLength(ADMIN_TEXT_MAX_LENGTH)
  resolution?: string;
}
