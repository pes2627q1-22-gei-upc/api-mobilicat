import { ApiProperty } from '@nestjs/swagger';
import { TIncident } from '../../../database/enums';
import { AffectationType } from '../enums/affectation-type.enum';

export class AffectationResponseDto {
  @ApiProperty({
    example: 'delay:1',
    description: 'The same while the affectation lasts',
  })
  id: string;

  @ApiProperty({ enum: AffectationType, enumName: 'AffectationType' })
  type: AffectationType;

  @ApiProperty({
    type: 'integer',
    description: '`sequence` of the first stretch it affects',
  })
  sequence: number;

  @ApiProperty({ example: 'L3' })
  lineName: string;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Only for DELAY',
  })
  delaySeconds: number | null;

  @ApiProperty({
    enum: TIncident,
    enumName: 'TIncident',
    nullable: true,
    description: 'Only for INCIDENT',
  })
  incidentType: TIncident | null;

  @ApiProperty({
    description:
      'False only for an incident reported by a user that nobody reviewed',
  })
  isConfirmed: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'As the operator or the user wrote it, not translated',
  })
  description: string | null;
}

export class ActiveRouteResponseDto {
  @ApiProperty({ format: 'uuid' })
  activeRouteId: string;

  @ApiProperty()
  destinationName: string;

  @ApiProperty({ format: 'date-time' })
  startedAt: Date;

  @ApiProperty({ format: 'date-time', description: 'Planned arrival' })
  endsAt: Date;

  @ApiProperty({
    type: [AffectationResponseDto],
    description: 'What affects the route now, the most serious first',
  })
  affectations: AffectationResponseDto[];
}
