import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import {
  MAX_INTERMEDIATE_STOPS,
  MAX_STRETCHES,
} from '../active-route.constants';

const WITH_ZONE = /(Z|[+-]\d{2}:\d{2})$/;
const ZONE_MESSAGE = '$property must have a time zone (Z or +01:00)';

export class ActiveStretchDto {
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    maximum: 100,
    example: 1,
    description:
      'Position of the stretch in the route. The affectations refer to it',
  })
  @IsInt()
  @Min(0)
  @Max(100)
  sequence: number;

  @ApiProperty({ maxLength: 100, example: 'L3' })
  @SanitizeText()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lineName: string;

  @ApiProperty({ format: 'uuid', description: '`routeId` of the stretch' })
  @IsUUID()
  routeId: string;

  @ApiProperty({ format: 'uuid', description: '`from.stopId`' })
  @IsUUID()
  fromStopId: string;

  @ApiProperty({ format: 'uuid', description: '`to.stopId`' })
  @IsUUID()
  toStopId: string;

  @ApiProperty({
    type: [String],
    format: 'uuid',
    maxItems: MAX_INTERMEDIATE_STOPS,
    description: '`stopId` of the stops in between, without the null ones',
  })
  @IsArray()
  @ArrayMaxSize(MAX_INTERMEDIATE_STOPS)
  @IsUUID(undefined, { each: true })
  intermediateStopIds: string[];

  @ApiProperty({ format: 'date-time', example: '2026-12-14T10:13:00Z' })
  @IsISO8601({ strict: true })
  @Matches(WITH_ZONE, { message: ZONE_MESSAGE })
  scheduledStartTime: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-14T10:30:00Z' })
  @IsISO8601({ strict: true })
  @Matches(WITH_ZONE, { message: ZONE_MESSAGE })
  endTime: string;
}

export class StartActiveRouteDto {
  @ApiProperty({ maxLength: 200, example: 'Sagrada Família' })
  @SanitizeText()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  destinationName: string;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-14T10:40:00Z',
    description: 'Planned arrival: in the future, at most 24 h from now',
  })
  @IsISO8601({ strict: true })
  @Matches(WITH_ZONE, { message: ZONE_MESSAGE })
  endsAt: string;

  @ApiProperty({
    type: [ActiveStretchDto],
    minItems: 1,
    maxItems: MAX_STRETCHES,
    description: 'Only the public transport stretches, in order',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_STRETCHES)
  @ValidateNested({ each: true })
  @Type(() => ActiveStretchDto)
  stretches: ActiveStretchDto[];
}
