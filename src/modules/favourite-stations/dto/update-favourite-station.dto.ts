import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateFavouriteStationDto } from './create-favourite-station.dto';

export class UpdateFavouriteStationDto extends PartialType(
  OmitType(CreateFavouriteStationDto, ['stationId'] as const),
) {}
