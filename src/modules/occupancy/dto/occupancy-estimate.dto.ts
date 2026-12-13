import { ApiProperty } from '@nestjs/swagger';
import { TOccupancyLevel } from '../../../database/enums';
import { OccupancySource } from '../enums/occupancy-source.enum';

/** How full a trip or a line is estimated to be. */
export class OccupancyEstimateDto {
  @ApiProperty({ enum: TOccupancyLevel, enumName: 'TOccupancyLevel' })
  level: TOccupancyLevel;

  @ApiProperty({ enum: OccupancySource, enumName: 'OccupancySource' })
  source: OccupancySource;

  @ApiProperty({
    type: 'integer',
    example: 3,
    description: 'Recent reports in the estimate: one per user, the latest',
  })
  reportCount: number;

  @ApiProperty({ type: Date, description: 'When the latest report was sent' })
  updatedAt: Date;
}
