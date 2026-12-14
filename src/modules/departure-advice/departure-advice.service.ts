import { Injectable } from '@nestjs/common';
import { RoutesQueryDto } from '../routes/dto/routes-query.dto';
import { StretchMode } from '../routes/enums/stretch-mode.enum';
import { RoutesService } from '../routes/routes.service';
import { CANDIDATE_ROUTES } from './departure-advice.constants';
import type { DepartureAdviceQueryDto } from './dto/departure-advice-query.dto';
import type { DepartureAdviceListResponseDto } from './dto/departure-advice-response.dto';
import {
  nextDepartures,
  toIsoSeconds,
} from './helpers/departure-advice.helper';

@Injectable()
export class DepartureAdviceService {
  constructor(private readonly routesService: RoutesService) {}

  /** When to leave `from` to go to `to`. 503 if the planner is down. */
  async find({
    from,
    to,
    limit,
  }: DepartureAdviceQueryDto): Promise<DepartureAdviceListResponseDto> {
    // Whole seconds, like the times of the routes: one that starts right now
    // must not look like it has already left
    const now = Math.floor(Date.now() / 1000) * 1000;
    const generatedAt = toIsoSeconds(now);

    const { routes } = await this.routesService.plan(
      Object.assign(new RoutesQueryDto(), {
        from,
        to,
        time: generatedAt,
        // Walking to the stop is always allowed. Leaving WALK out only drops
        // the routes without any vehicle to catch
        modes: [StretchMode.PUBLIC_TRANSPORT],
        limit: CANDIDATE_ROUTES,
      }),
    );
    return { generatedAt, departures: nextDepartures(routes, now, limit) };
  }
}
