import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateFavouriteRouteDto } from './create-favourite-route.dto';

export class UpdateFavouriteRouteDto extends PartialType(
  OmitType(CreateFavouriteRouteDto, ['itinerary'] as const),
) {}
