import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DelayHistory } from '../../database/entities/gtfs/delay-history.entity';
import { StopRoute } from '../../database/entities/gtfs/stop-route.entity';
import { MIN_SAMPLE_SIZE, ON_TIME_SECONDS } from './delays.constants';
import type { DelayResponseDto } from './dto/delay-response.dto';
import { ExpectedDelayResponseDto } from './dto/expected-delay-response.dto';
import type {
  LinePunctualityResponseDto,
  PunctualityDayResponseDto,
} from './dto/line-punctuality-response.dto';
import { DelayBasis } from './enums/delay-basis.enum';
import { median } from './helpers/median.helper';
import { toTimeSlot } from './helpers/time-slot.helper';

/** A departure in the timetable. */
export interface ScheduledCall {
  routeId: string;
  stopId: string;
  scheduledAt: Date;
}

/** Past departures like one of the timetable, enough to tell what is usual. */
export interface DelaySample {
  basis: DelayBasis;
  /** Seconds late, negative when early. Never empty. */
  delays: number[];
}

type Slot = Pick<DelayHistory, 'weekday' | 'timeBand' | 'delays'>;

const HISTORY_QUERY = `
  SELECT "route_id" AS "routeId", "stop_id" AS "stopId", "weekday",
         "time_band" AS "timeBand", "delays"
  FROM "delay_history"
  JOIN unnest($1::uuid[], $2::uuid[]) AS c("route_id", "stop_id")
    USING ("route_id", "stop_id")
`;

const PUNCTUALITY_QUERY = `
  SELECT "weekday",
         round(100.0 * count(*) FILTER (WHERE delay BETWEEN $2 AND $3)
           / count(*))::int AS "onTimePercentage",
         count(*)::int AS "sampleSize"
  FROM "delay_history", unnest("delays") AS delay
  WHERE "route_id" = $1
  GROUP BY "weekday"
  HAVING count(*) >= $4
  ORDER BY "weekday"
`;

const keyOf = (call: { routeId: string; stopId: string }): string =>
  `${call.routeId}|${call.stopId}`;

/** The median: one very late bus does not change what is usual. */
export const toExpectedDelay = ({
  basis,
  delays,
}: DelaySample): ExpectedDelayResponseDto => ({
  seconds: median(delays),
  sampleSize: delays.length,
  basis,
});

/** Predicts delays from the history that DelayCollectorService saves. */
@Injectable()
export class DelayPredictionService {
  constructor(
    @InjectRepository(DelayHistory)
    private readonly historyRepo: Repository<DelayHistory>,
    @InjectRepository(StopRoute)
    private readonly stopRoutesRepo: Repository<StopRoute>,
  ) {}

  //used by /delays/:agencyId/:routeId/:stopId
  async findOne(
    agencyId: string,
    routeId: string,
    stopId: string,
    at: Date,
  ): Promise<DelayResponseDto> {
    const calls = await this.stopRoutesRepo.existsBy({
      routeId,
      stopId,
      route: { agencyId },
    });
    if (!calls) {
      throw new NotFoundException(`Line ${routeId} not found at ${stopId}`);
    }
    const [expectedDelay] = await this.predict([
      { routeId, stopId, scheduledAt: at },
    ]);
    return { agencyId, routeId, stopId, at, expectedDelay };
  }

  //used by /delays/:agencyId/:routeId
  async findPunctuality(
    agencyId: string,
    routeId: string,
  ): Promise<LinePunctualityResponseDto> {
    if (
      !(await this.stopRoutesRepo.existsBy({ routeId, route: { agencyId } }))
    ) {
      throw new NotFoundException(`Line ${routeId} not found`);
    }
    const days: PunctualityDayResponseDto[] = await this.historyRepo.query(
      PUNCTUALITY_QUERY,
      [routeId, ON_TIME_SECONDS.min, ON_TIME_SECONDS.max, MIN_SAMPLE_SIZE],
    );
    return { agencyId, routeId, days };
  }

  /**
   * The usual delay of each call, in the same order and with one query. Null
   * when there are too few past departures to tell.
   */
  async predict(
    calls: ScheduledCall[],
  ): Promise<(ExpectedDelayResponseDto | null)[]> {
    const samples = await this.findSamples(calls);
    return samples.map((sample) => sample && toExpectedDelay(sample));
  }

  /** The past departures behind each prediction, in the same order. */
  async findSamples(calls: ScheduledCall[]): Promise<(DelaySample | null)[]> {
    if (calls.length === 0) return [];

    const pairs = [...new Map(calls.map((c) => [keyOf(c), c])).values()];
    const rows: (Slot & { routeId: string; stopId: string })[] =
      await this.historyRepo.query(HISTORY_QUERY, [
        pairs.map(({ routeId }) => routeId),
        pairs.map(({ stopId }) => stopId),
      ]);
    const slots = new Map<string, Slot[]>();
    for (const row of rows) {
      const group = slots.get(keyOf(row)) ?? [];
      group.push(row);
      slots.set(keyOf(row), group);
    }

    // Departures of a board share line and slot: work each one out once
    const known = new Map<string, DelaySample | null>();
    return calls.map((call) => {
      const { weekday, timeBand } = toTimeSlot(call.scheduledAt);
      const key = `${keyOf(call)}|${weekday}|${timeBand}`;
      let sample = known.get(key);
      if (sample === undefined) {
        sample = this.sampleOf(slots.get(keyOf(call)) ?? [], weekday, timeBand);
        known.set(key, sample);
      }
      return sample;
    });
  }

  /** Uses the most specific group with enough departures. */
  private sampleOf(
    slots: Slot[],
    weekday: number,
    timeBand: number,
  ): DelaySample | null {
    const sameTime = slots.filter((slot) => slot.timeBand === timeBand);
    const groups: [DelayBasis, Slot[]][] = [
      [
        DelayBasis.WEEKDAY_AND_TIME,
        sameTime.filter((slot) => slot.weekday === weekday),
      ],
      [DelayBasis.TIME, sameTime],
      [DelayBasis.STOP, slots],
    ];
    for (const [basis, group] of groups) {
      const delays = group.flatMap((slot) => slot.delays);
      if (delays.length >= MIN_SAMPLE_SIZE) return { basis, delays };
    }
    return null;
  }
}
