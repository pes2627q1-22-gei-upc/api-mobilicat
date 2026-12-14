import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { describeEnum } from '../../../common/helpers/enum-description.helper';
import {
  SAFE_ARRIVAL_SECONDS,
  TIGHT_TRANSFER_SECONDS,
} from '../arrival-estimate.constants';
import { ArrivalLevel, TransferRisk } from '../enums/arrival-estimate.enum';

const SAFE_MINUTES = SAFE_ARRIVAL_SECONDS / 60;
const TIGHT_MINUTES = TIGHT_TRANSFER_SECONDS / 60;

/** Whether a route gets to the destination by `targetArrival`. */
export class ArrivalEstimateResponseDto {
  @Expose()
  @ApiProperty({
    enum: ArrivalLevel,
    enumName: 'ArrivalLevel',
    description: describeEnum('The answer in one word.', {
      [ArrivalLevel.ON_TIME]: `at least ${SAFE_MINUTES} minutes to spare and \`transferRisk\` is \`NONE\``,
      [ArrivalLevel.AT_RISK]: `less than ${SAFE_MINUTES} minutes to spare, or \`transferRisk\` is \`TIGHT\``,
      [ArrivalLevel.LATE]:
        'after `targetArrival`, or `transferRisk` is `MISSED`',
    }),
  })
  level: ArrivalLevel;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-11-12T07:54:40Z',
    description:
      'When the user is expected to arrive, ISO 8601 in UTC: the `endTime` ' +
      'of the route plus the usual delay (`expectedDelay`) of the lines ' +
      'without realtime. It assumes that no transfer is missed',
  })
  estimatedArrival: string;

  @Expose()
  @ApiProperty({
    type: 'integer',
    example: 320,
    description:
      'Seconds from `estimatedArrival` to `targetArrival`. Negative when ' +
      'the user arrives late',
  })
  marginSeconds: number;

  @Expose()
  @ApiProperty({
    enum: TransferRisk,
    enumName: 'TransferRisk',
    description: describeEnum(
      'The worst transfer of the route, after walking and after the usual ' +
        'delay of the previous line. A transfer to the metro counts one ' +
        'step less, because the next one comes soon.',
      {
        [TransferRisk.NONE]: 'no transfers, or all of them with time to spare',
        [TransferRisk.TIGHT]: `less than ${TIGHT_MINUTES} minutes to spare`,
        [TransferRisk.MISSED]:
          'the next vehicle leaves before the user gets to the stop',
      },
    ),
  })
  transferRisk: TransferRisk;
}
