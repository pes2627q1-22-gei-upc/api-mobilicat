import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ExpectedDelayResponseDto } from './expected-delay-response.dto';

export class DelayResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  routeId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  stopId: string;

  @Expose()
  @ApiProperty({ description: 'Departure the delay is predicted for' })
  at: Date;

  @Expose()
  @Type(() => ExpectedDelayResponseDto)
  @ApiProperty({
    type: ExpectedDelayResponseDto,
    nullable: true,
    description: 'Null when there are too few past departures to tell',
  })
  expectedDelay: ExpectedDelayResponseDto | null;
}
