import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { CanonicalUuid } from '../../../common/validation/canonical-uuid';
import { TIncident } from '../../../database/enums';
import { IncidentStatus } from '../enums/incident-status.enum';

export class ListIncidentsQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Only the incidents of this line (the line sheet)',
  })
  @IsOptional()
  @CanonicalUuid()
  @IsUUID()
  routeId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Only the incidents of this stop (the stop sheet)',
  })
  @IsOptional()
  @CanonicalUuid()
  @IsUUID()
  stopId?: string;

  @ApiPropertyOptional({ enum: TIncident, enumName: 'TIncident' })
  @IsOptional()
  @IsEnum(TIncident)
  type?: TIncident;

  @ApiPropertyOptional({
    enum: IncidentStatus,
    enumName: 'IncidentStatus',
    default: IncidentStatus.ACTIVE,
    description: 'Defaults to the incidents happening now',
  })
  @IsOptional()
  @IsEnum(IncidentStatus)
  status?: IncidentStatus;
}
