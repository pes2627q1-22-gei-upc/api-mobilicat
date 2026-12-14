import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { TStatus } from '../../../database/enums';

/**
 * Live status of a docking station (GBFS station_status), as OTP last
 * fetched it: its feeds are polled every minute.
 */
export class StationStatusResponseDto {
  @Expose()
  @ApiProperty({ type: 'integer' })
  numBikesAvailable: number;

  @Expose()
  @ApiProperty({ type: 'integer', nullable: true })
  numBikesDisabled: number | null;

  @Expose()
  @ApiProperty({ type: 'integer' })
  numDocksAvailable: number;

  @Expose()
  @ApiProperty({ type: 'integer', nullable: true })
  numDocksDisabled: number | null;

  @Expose()
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'integer' },
    description: 'Bikes available, keyed by vehicle type',
  })
  vehicleTypesAvailable: Record<string, number>;

  @Expose()
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'integer' },
    description: 'Free docks, keyed by vehicle type',
  })
  vehicleDocksAvailable: Record<string, number>;

  @Expose()
  @ApiProperty({ enum: TStatus, enumName: 'TStatus' })
  status: TStatus;

  @Expose()
  @ApiProperty()
  isInstalled: boolean;

  @Expose()
  @ApiProperty()
  isRenting: boolean;

  @Expose()
  @ApiProperty()
  isReturning: boolean;
}
