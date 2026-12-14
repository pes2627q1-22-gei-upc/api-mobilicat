import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type EntityManager, Repository } from 'typeorm';
import { DelayHistory } from '../../database/entities/gtfs/delay-history.entity';
import { MAX_DELAYS_PER_SLOT } from './delays.constants';
import { toTimeSlot } from './helpers/time-slot.helper';

/** A departure that already left, and how late it was. */
export interface ObservedDelay {
  routeId: string;
  stopId: string;
  scheduledAt: Date;
  /** Negative when it left early. */
  delaySeconds: number;
}

// Lines and stops deleted by the OTP sync in the meantime are skipped
const APPEND_QUERY = `
  INSERT INTO "delay_history" AS h
    ("route_id", "stop_id", "weekday", "time_band", "delays")
  SELECT n."routeId", n."stopId", n."weekday", n."timeBand",
         n."delays"[GREATEST(1, cardinality(n."delays") - $2::int + 1):]
  FROM jsonb_to_recordset($1::jsonb) AS n(
    "routeId" uuid, "stopId" uuid, "weekday" smallint, "timeBand" smallint,
    "delays" smallint[]
  )
  JOIN "routes" r ON r."route_id" = n."routeId"
  JOIN "stops" s ON s."location_id" = n."stopId"
  ON CONFLICT ("route_id", "stop_id", "weekday", "time_band") DO UPDATE SET
    "delays" = (h."delays" || EXCLUDED."delays")[
      GREATEST(
        1,
        cardinality(h."delays") + cardinality(EXCLUDED."delays") - $2::int + 1
      ):
    ],
    "updated_at" = now()
`;

@Injectable()
export class DelayHistoryService {
  constructor(
    @InjectRepository(DelayHistory)
    private readonly historyRepo: Repository<DelayHistory>,
  ) {}

  /**
   * Adds the delays to their slots, which keep only the latest ones. Pass
   * `manager` to do it in its transaction.
   */
  async append(
    observed: ObservedDelay[],
    manager?: EntityManager,
  ): Promise<void> {
    if (observed.length === 0) return;

    const slots = new Map<
      string,
      Pick<
        DelayHistory,
        'routeId' | 'stopId' | 'weekday' | 'timeBand' | 'delays'
      >
    >();
    const byTime = [...observed].sort(
      (a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime(),
    );
    for (const { routeId, stopId, scheduledAt, delaySeconds } of byTime) {
      const { weekday, timeBand } = toTimeSlot(scheduledAt);
      const key = [routeId, stopId, weekday, timeBand].join('|');
      const slot = slots.get(key) ?? {
        routeId,
        stopId,
        weekday,
        timeBand,
        delays: [],
      };
      slot.delays.push(delaySeconds);
      slots.set(key, slot);
    }
    await (manager ?? this.historyRepo).query(APPEND_QUERY, [
      JSON.stringify([...slots.values()]),
      MAX_DELAYS_PER_SLOT,
    ]);
  }
}
