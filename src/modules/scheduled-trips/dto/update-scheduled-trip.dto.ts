import { PartialType } from '@nestjs/swagger';
import { CreateScheduledTripDto } from './create-scheduled-trip.dto';

// skipNullProperties: false validates null too, so it is a 400 in the fields
// that cannot be empty. In the optional ones, null clears the value.
export class UpdateScheduledTripDto extends PartialType(
  CreateScheduledTripDto,
  { skipNullProperties: false },
) {}
