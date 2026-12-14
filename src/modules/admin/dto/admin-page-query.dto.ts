import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import {
  ADMIN_PAGE_DEFAULT_LIMIT,
  ADMIN_PAGE_MAX_LIMIT,
} from '../admin.constants';

export class AdminPageQueryDto {
  @ApiPropertyOptional({ type: 'integer', minimum: 1, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  // Far from overflowing the OFFSET
  @Max(1_000_000)
  page: number = 1;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: ADMIN_PAGE_MAX_LIMIT,
    default: ADMIN_PAGE_DEFAULT_LIMIT,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ADMIN_PAGE_MAX_LIMIT)
  limit: number = ADMIN_PAGE_DEFAULT_LIMIT;
}

/** `skip` and `take` of a TypeORM query for this page. */
export function pageWindow({ page, limit }: AdminPageQueryDto): {
  skip: number;
  take: number;
} {
  return { skip: (page - 1) * limit, take: limit };
}
