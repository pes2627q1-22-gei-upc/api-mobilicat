import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDefined,
  IsEnum,
  IsISO8601,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';
import { CanonicalUuid } from '../../../common/validation/canonical-uuid';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import { TIncident } from '../../../database/enums';
import {
  INCIDENT_DESCRIPTION_MAX_LENGTH,
  UTC_OFFSET_PATTERN,
} from '../incidents.constants';

const PLACE_REQUIRED = 'routeId or stopId is required';

// Unlike @IsOptional, only a missing field skips validation: null is a 400
const unlessMissing = () => ValidateIf((_, value) => value !== undefined);

export class CreateIncidentDto {
  @ApiProperty({ enum: TIncident, enumName: 'TIncident', example: 'DELAY' })
  @IsEnum(TIncident)
  type: TIncident;

  @ApiProperty({
    minLength: 1,
    maxLength: INCIDENT_DESCRIPTION_MAX_LENGTH,
    example: 'El bus va con 15 minutos de retraso por un accidente',
  })
  @SanitizeText()
  @IsString()
  @Length(1, INCIDENT_DESCRIPTION_MAX_LENGTH)
  description: string;

  // The line form (Taiga #237) sends routeId, the stop form (#249) stopId.
  // At least one of the two: when both are missing, both fail.
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'routeId of the affected line, as /lines returns it. routeId, stopId ' +
      'or both',
  })
  @ValidateIf((dto: CreateIncidentDto) => isPlaceChecked(dto, 'routeId'))
  @IsDefined({ message: PLACE_REQUIRED })
  @CanonicalUuid()
  @IsUUID()
  routeId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'stopId of the affected stop, as /stops returns it. routeId, stopId ' +
      'or both',
  })
  @ValidateIf((dto: CreateIncidentDto) => isPlaceChecked(dto, 'stopId'))
  @IsDefined({ message: PLACE_REQUIRED })
  @CanonicalUuid()
  @IsUUID()
  stopId?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    example: '2026-11-27T12:00:00+01:00',
    description:
      'When it started or will start, with a UTC offset. From 1 h ago to ' +
      '24 h from now. Defaults to now',
  })
  @unlessMissing()
  @IsISO8601({ strict: true })
  @Matches(UTC_OFFSET_PATTERN, {
    message: 'startsAt must include a UTC offset',
  })
  startsAt?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    example: '2026-11-27T14:00:00+01:00',
    description:
      'When it ends, with a UTC offset. After startsAt and at most 24 h ' +
      'later. Defaults to 2 h after startsAt',
  })
  @unlessMissing()
  @IsISO8601({ strict: true })
  @Matches(UTC_OFFSET_PATTERN, { message: 'endsAt must include a UTC offset' })
  endsAt?: string;
}

/** A place field is validated when it is sent, or when neither is. */
function isPlaceChecked(
  dto: CreateIncidentDto,
  field: 'routeId' | 'stopId',
): boolean {
  return (
    dto[field] !== undefined ||
    (dto.routeId === undefined && dto.stopId === undefined)
  );
}
