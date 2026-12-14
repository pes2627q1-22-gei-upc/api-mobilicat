import { ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { RoutesQueryDto } from '../../routes/dto/routes-query.dto';
import {
  DEFAULT_DEPARTURES,
  MAX_DEPARTURES,
} from '../departure-advice.constants';

/** `from` is the current location of the user, `to` the destination. */
export class DepartureAdviceQueryDto extends PickType(RoutesQueryDto, [
  'from',
  'to',
] as const) {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: MAX_DEPARTURES,
    default: DEFAULT_DEPARTURES,
    description: 'Most departures to return. Fewer may come back, or none',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DEPARTURES)
  limit: number = DEFAULT_DEPARTURES;
}
