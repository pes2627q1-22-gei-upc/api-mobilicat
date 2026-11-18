import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsLatitude, IsLongitude } from 'class-validator';
import { IsInServiceArea } from '../validation/service-area';

export class RouteQueryDto {
  @ApiProperty({ minimum: -90, maximum: 90, example: 41.3851 })
  @Type(() => Number)
  @IsLatitude()
  @IsInServiceArea('fromLon')
  fromLat: number;

  @ApiProperty({ minimum: -180, maximum: 180, example: 2.1734 })
  @Type(() => Number)
  @IsLongitude()
  fromLon: number;

  @ApiProperty({ minimum: -90, maximum: 90, example: 41.4036 })
  @Type(() => Number)
  @IsLatitude()
  @IsInServiceArea('toLon')
  toLat: number;

  @ApiProperty({ minimum: -180, maximum: 180, example: 2.1744 })
  @Type(() => Number)
  @IsLongitude()
  toLon: number;
}
