import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { Stop } from './stop.entity';
import { Trip } from './trip.entity';

// Times are service times: seconds since the start of the service day. They
// can go past 86 400 (GTFS writes trips after midnight as e.g. 25:10:00).
@Entity('stop_times')
@Index('idx_stop_times_stop_id_departure_time', ['stopId', 'departureTime'])
@Check(
  'chk_stop_times_order',
  '"arrival_time" IS NULL OR "departure_time" IS NULL OR "departure_time" >= "arrival_time"',
)
@Check('chk_stop_times_stop_sequence_nonneg', '"stop_sequence" >= 0')
@Check('chk_stop_times_arrival_time_nonneg', '"arrival_time" >= 0')
@Check('chk_stop_times_departure_time_nonneg', '"departure_time" >= 0')
@Check(
  'chk_stop_times_start_pickup_drop_off_window_nonneg',
  '"start_pickup_drop_off_window" >= 0',
)
@Check(
  'chk_stop_times_end_pickup_drop_off_window_nonneg',
  '"end_pickup_drop_off_window" >= 0',
)
export class StopTime {
  @PrimaryColumn('uuid')
  tripId: string;

  @PrimaryColumn('integer')
  stopSequence: number;

  @ManyToOne(() => Trip, (trip) => trip.stopTimes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'trip_id' })
  trip: Trip;

  @Column('uuid')
  stopId: string;

  @ManyToOne(() => Stop, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'stop_id', referencedColumnName: 'locationId' })
  stop: Stop;

  @Column('integer', { nullable: true })
  arrivalTime: number | null;

  @Column('integer', { nullable: true })
  departureTime: number | null;

  @Column('text', { nullable: true })
  stopHeadsign: string | null;

  @Column('integer', { nullable: true })
  startPickupDropOffWindow: number | null;

  @Column('integer', { nullable: true })
  endPickupDropOffWindow: number | null;
}
