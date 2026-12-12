import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateFavouriteLineDto } from './create-favourite-line.dto';

// skipNullProperties: false validates null too, so it is a 400 (NOT NULL
// columns) instead of reaching the database
export class UpdateFavouriteLineDto extends PartialType(
  OmitType(CreateFavouriteLineDto, ['routeId'] as const),
  { skipNullProperties: false },
) {}
