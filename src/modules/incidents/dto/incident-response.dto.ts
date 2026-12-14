import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';
import {
  TDataSource,
  TIncident,
  TIncidentValidation,
} from '../../../database/enums';
import { IncidentStatus } from '../enums/incident-status.enum';
import { IncidentVotesResponseDto } from './incident-votes-response.dto';

export class IncidentResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  incidentId: string;

  @Expose()
  @ApiProperty({ enum: TIncident, enumName: 'TIncident' })
  type: TIncident;

  @Expose()
  @ApiProperty({
    enum: TDataSource,
    enumName: 'TDataSource',
    description: 'COMMUNITY when a user reported it, OFFICIAL from an operator',
  })
  source: TDataSource;

  @Expose()
  @ApiProperty({
    enum: IncidentStatus,
    enumName: 'IncidentStatus',
    description: 'Computed from startsAt and endsAt at the time of the request',
  })
  status: IncidentStatus;

  @Expose()
  @ApiProperty({
    enum: TIncidentValidation,
    enumName: 'TIncidentValidation',
    description:
      'Whether an administrator confirmed it. DISMISSED ones are only ' +
      'returned to their author. Official incidents are not reviewed',
  })
  validation: TIncidentValidation;

  @Expose()
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  agencyId: string | null;

  @Expose()
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  routeId: string | null;

  @Expose()
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  stopId: string | null;

  @Expose()
  @Type(() => GeoPointDto)
  @ApiProperty({
    type: GeoPointDto,
    nullable: true,
    description: 'Where the stop is, to draw it on the map. Null without stop',
  })
  location: GeoPointDto | null;

  @Expose()
  @ApiProperty()
  description: string;

  @Expose()
  @ApiProperty({ format: 'date-time' })
  startsAt: Date;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Null: until it is closed (official incidents only)',
  })
  endsAt: Date | null;

  @Expose()
  @ApiProperty({ format: 'date-time' })
  createdAt: Date;

  @Expose()
  @ApiProperty({
    description:
      'The caller reported it, so it can edit or close it. False without token',
  })
  isMine: boolean;

  @Expose()
  @Type(() => IncidentVotesResponseDto)
  @ApiProperty({ type: IncidentVotesResponseDto })
  votes: IncidentVotesResponseDto;
}
