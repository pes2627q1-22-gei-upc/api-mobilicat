import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** Public data of an agency: a transit operator or a bike sharing system. */
export class ProviderResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'agency_id in the GTFS feed',
  })
  sourceId: string | null;

  @Expose()
  @ApiProperty()
  agencyName: string;

  @Expose()
  @ApiProperty()
  agencyUrl: string;

  @Expose()
  @ApiProperty({ example: 'Europe/Madrid' })
  agencyTimezone: string;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  agencyPhone: string | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  agencyFareUrl: string | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  agencyEmail: string | null;
}
