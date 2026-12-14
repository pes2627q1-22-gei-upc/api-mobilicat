import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { describeEnum } from '../../../common/helpers/enum-description.helper';
import { ReliabilityFactor, ReliabilityLevel } from '../enums/reliability.enum';
import { HIGH_SCORE, MEDIUM_SCORE } from '../reliability.constants';

export class ReliabilityFactorResponseDto {
  @Expose()
  @ApiProperty({
    enum: ReliabilityFactor,
    enumName: 'ReliabilityFactor',
    description: describeEnum('What `value` is:', {
      [ReliabilityFactor.PUNCTUALITY]:
        'percentage of past departures on time (2 minutes early to 5 late) ' +
        'of the line of the route with the worst record. Null when no line ' +
        'has enough history',
      [ReliabilityFactor.TRANSFERS]: 'number of transfers',
      [ReliabilityFactor.TRANSFER_MARGIN]:
        'spare seconds at the tightest transfer, after walking and after ' +
        'the usual delay of the previous line. Null without transfers',
      [ReliabilityFactor.INCIDENTS]:
        'active operator alerts and reported incidents that affect the route',
    }),
  })
  factor: ReliabilityFactor;

  @Expose()
  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 92,
    description: 'What was measured. Its unit depends on `factor`',
  })
  value: number | null;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 3,
    description: 'Points the route loses for it. 0: nothing to worry about',
  })
  penalty: number;
}

/** How likely it is that a route goes as planned. */
export class ReliabilityResponseDto {
  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    maximum: 100,
    example: 82,
    description: '100 minus the `penalty` of every factor, never below 0',
  })
  score: number;

  @Expose()
  @ApiProperty({
    enum: ReliabilityLevel,
    enumName: 'ReliabilityLevel',
    description: describeEnum('The score in words.', {
      [ReliabilityLevel.HIGH]: `${HIGH_SCORE} or more`,
      [ReliabilityLevel.MEDIUM]: `${MEDIUM_SCORE} to ${HIGH_SCORE - 1}`,
      [ReliabilityLevel.LOW]: `less than ${MEDIUM_SCORE}`,
    }),
  })
  level: ReliabilityLevel;

  @Expose()
  @Type(() => ReliabilityFactorResponseDto)
  @ApiProperty({
    type: ReliabilityFactorResponseDto,
    isArray: true,
    description: 'Every factor, always in the same order',
  })
  factors: ReliabilityFactorResponseDto[];
}
