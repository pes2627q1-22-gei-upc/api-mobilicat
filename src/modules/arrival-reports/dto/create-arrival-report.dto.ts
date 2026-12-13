import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsUUID } from 'class-validator';
import { CanonicalUuid } from '../../../common/validation/canonical-uuid';

export class CreateArrivalReportDto {
  @ApiProperty({
    format: 'uuid',
    description: 'stopId of the stop, as /stops and /departures return it',
  })
  @CanonicalUuid()
  @IsUUID()
  stopId: string;

  @ApiProperty({
    format: 'uuid',
    description: 'routeId of the line, as /lines and /departures return it',
  })
  @CanonicalUuid()
  @IsUUID()
  routeId: string;

  @ApiPropertyOptional({
    type: Boolean,
    nullable: true,
    description:
      'Direction of the vehicle (GTFS direction_id: false = 0, true = 1), ' +
      'if the app knows it. Helps at stops served in both directions. ' +
      'null (as /departures returns an unknown direction) is the same as ' +
      'leaving it out',
  })
  // IsOptional also lets null through
  @IsOptional()
  @IsBoolean()
  directionId?: boolean | null;
}
