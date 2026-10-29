import { plainToInstance } from 'class-transformer';
import { Route } from '../../../database/entities/gtfs/route.entity';
import { LineResponseDto } from '../dto/line-response.dto';

/** A route in our format, without its directions. */
export function toLineResponse(route: Route): LineResponseDto {
  return plainToInstance(LineResponseDto, route, {
    excludeExtraneousValues: true,
  });
}
