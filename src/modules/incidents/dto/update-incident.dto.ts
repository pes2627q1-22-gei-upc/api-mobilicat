import { PartialType, PickType } from '@nestjs/swagger';
import { CreateIncidentDto } from './create-incident.dto';

// The place and the start stay as they were reported: a different place is a
// different incident. skipNullProperties: false validates null too, so it is
// a 400 instead of reaching the NOT NULL columns.
export class UpdateIncidentDto extends PartialType(
  PickType(CreateIncidentDto, ['type', 'description', 'endsAt'] as const),
  { skipNullProperties: false },
) {}
