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
import { TOccupancyLevel } from '../../../database/enums';
import {
  MAX_JOURNEY_ID_LENGTH,
  MAX_VEHICLE_ID_LENGTH,
} from '../occupancy.constants';

// IsOptional also lets null through: it is the same as leaving the field out
export class CreateOccupancyReportDto {
  @ApiProperty({ format: 'uuid', description: 'agencyId of the line' })
  @CanonicalUuid()
  @IsUUID()
  agencyId: string;

  @ApiProperty({
    format: 'uuid',
    description: 'routeId of the line, as /vehicles and /departures return it',
  })
  @CanonicalUuid()
  @IsUUID()
  routeId: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: MAX_JOURNEY_ID_LENGTH,
    description:
      'The trip, as /vehicles and /departures return it. Without it the ' +
      'report is about the line',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_JOURNEY_ID_LENGTH)
  journeyId?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: MAX_VEHICLE_ID_LENGTH,
    description: 'The vehicle, as /vehicles returns it. It is not checked',
  })
  @IsOptional()
  @SanitizeText()
  @IsString()
  @MaxLength(MAX_VEHICLE_ID_LENGTH)
  vehicleId?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'stopId of the stop the user reports from, if any',
  })
  @IsOptional()
  @CanonicalUuid()
  @IsUUID()
  stopId?: string | null;

  @ApiProperty({ enum: TOccupancyLevel, enumName: 'TOccupancyLevel' })
  @IsEnum(TOccupancyLevel)
  level: TOccupancyLevel;
}
