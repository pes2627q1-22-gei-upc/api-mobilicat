import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CanonicalUuid } from '../../../common/validation/canonical-uuid';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import { TReportReason, TReportTarget } from '../../../database/enums';
import { REPORT_COMMENT_MAX_LENGTH } from '../moderation.constants';

export class CreateReportDto {
  @ApiProperty({ enum: TReportTarget, enumName: 'TReportTarget' })
  @IsEnum(TReportTarget)
  targetType: TReportTarget;

  @ApiProperty({
    format: 'uuid',
    description: 'messageId or incidentId, depending on targetType',
  })
  @CanonicalUuid()
  @IsUUID()
  targetId: string;

  @ApiProperty({ enum: TReportReason, enumName: 'TReportReason' })
  @IsEnum(TReportReason)
  reason: TReportReason;

  @ApiPropertyOptional({ maxLength: REPORT_COMMENT_MAX_LENGTH })
  @IsOptional()
  @SanitizeText()
  @IsString()
  @MaxLength(REPORT_COMMENT_MAX_LENGTH)
  comment?: string;
}
