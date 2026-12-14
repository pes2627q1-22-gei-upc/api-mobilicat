import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { describeEnum } from '../../../common/helpers/enum-description.helper';
import { CongestionLevel } from '../../aprop/enums/congestion-level.enum';
import { CONGESTION_LEVEL_DESCRIPTIONS } from '../docs/enum-descriptions';

/**
 * How crowded a stop is expected to be while the user is there, from the
 * events nearby (concerts, matches, fairs...) that AProp! knows about.
 */
export class CongestionResponseDto {
  @Expose()
  @ApiProperty({
    enum: CongestionLevel,
    enumName: 'CongestionLevel',
    description: describeEnum(
      'How crowded the place is expected to be.',
      CONGESTION_LEVEL_DESCRIPTIONS,
    ),
  })
  level: CongestionLevel;

  @Expose()
  @ApiProperty({
    type: Number,
    minimum: 0.1,
    maximum: 1,
    example: 0.85,
    description:
      'Expected congestion, from 0.1 (no event nearby) to 1.0 (packed), ' +
      'with 2 decimals. `level` is derived from it',
  })
  factor: number;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 4,
    description:
      'Events within about 1 km of the place that overlap with the route',
  })
  eventsCount: number;
}
