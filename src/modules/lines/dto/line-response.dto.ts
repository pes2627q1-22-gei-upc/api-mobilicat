import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { TRoute } from '../../../database/enums';

/** Summary of a line (a GTFS route). */
export class LineResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  routeId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @ApiProperty({ description: 'route_id in the GTFS feed' })
  sourceId: string;

  @Expose()
  @ApiProperty({ type: String, nullable: true, example: 'L1' })
  routeShortName: string | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  routeLongName: string | null;

  @Expose()
  @ApiProperty({ enum: TRoute, enumName: 'TRoute' })
  routeType: TRoute;

  @Expose()
  @ApiProperty({ type: 'integer', description: 'Color as 0xRRGGBBAA' })
  routeColor: number;

  @Expose()
  @ApiProperty({ type: 'integer', description: 'Color as 0xRRGGBBAA' })
  routeTextColor: number;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  routeDesc: string | null;
}
