import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { Route } from './route.entity';
import { Stop } from './stop.entity';

/**
 * Latest real delays of a line at a stop, by day of the week and time of the
 * day. One row keeps them all in an array: a row per departure would be tens
 * of millions of them.
 */
@Entity('delay_history')
@Check('chk_delay_history_weekday', '"weekday" BETWEEN 1 AND 7')
@Check('chk_delay_history_time_band', '"time_band" BETWEEN 0 AND 11')
export class DelayHistory {
  @PrimaryColumn('uuid')
  routeId: string;

  @ManyToOne(() => Route, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'route_id' })
  route: Route;

  @PrimaryColumn('uuid')
  stopId: string;

  @ManyToOne(() => Stop, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stop_id', referencedColumnName: 'locationId' })
  stop: Stop;

  /** 1 (Monday) to 7 (Sunday), of the scheduled departure in local time. */
  @PrimaryColumn('smallint')
  weekday: number;

  /** Band of 2 hours of the scheduled departure: 0 is 00:00-01:59. */
  @PrimaryColumn('smallint')
  timeBand: number;

  /** Seconds (negative: early), oldest first. */
  @Column('smallint', { array: true })
  delays: number[];

  @Column('timestamptz', { default: () => 'now()' })
  updatedAt: Date;
}
