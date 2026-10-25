import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { TripResponseDto } from '../../trips/dto/trip-response.dto';
import { VehicleResponseDto } from '../../vehicles/dto/vehicle-response.dto';

/** Live vehicles of an agency and the trips they are running. */
export class LiveResponseDto {
  @Expose()
  @Type(() => VehicleResponseDto)
  @ApiProperty({ type: () => [VehicleResponseDto] })
  vehicles: VehicleResponseDto[];

  @Expose()
  @Type(() => TripResponseDto)
  @ApiProperty({ type: () => [TripResponseDto] })
  trips: TripResponseDto[];
}
