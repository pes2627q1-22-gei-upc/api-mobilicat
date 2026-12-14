import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { describeEnum } from '../../../common/helpers/enum-description.helper';
import { DelayBasis } from '../enums/delay-basis.enum';

/** Usual delay of a line at a stop, from its latest departures. */
export class ExpectedDelayResponseDto {
  @Expose()
  @ApiProperty({
    type: 'integer',
    example: 150,
    description:
      'Median of the delays, in seconds. Negative when it usually leaves ' +
      'early. Add it to the scheduled time to get the expected one',
  })
  seconds: number;

  @Expose()
  @ApiProperty({
    type: 'integer',
    example: 30,
    description: 'How many past departures it comes from',
  })
  sampleSize: number;

  @Expose()
  @ApiProperty({
    enum: DelayBasis,
    enumName: 'DelayBasis',
    description: describeEnum(
      'Which past departures were used: the most specific group with enough ' +
        'of them.',
      {
        [DelayBasis.WEEKDAY_AND_TIME]:
          'same line and stop, same day of the week and time band (2 hours)',
        [DelayBasis.TIME]: 'same line, stop and time band, any day',
        [DelayBasis.STOP]: 'same line and stop, at any time',
      },
    ),
  })
  basis: DelayBasis;
}
