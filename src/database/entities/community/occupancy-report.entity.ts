import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TOccupancyLevel } from '../../enums';
import { Route } from '../gtfs/route.entity';
import { Stop } from '../gtfs/stop.entity';
import { User } from '../user/user.entity';

/**
 * How full a vehicle is, reported by a user. It is about one trip (trip +
 * service date) or, without it, about the line.
 *
 * Trips are not synced from OTP, so the trip is kept with its id in the GTFS
 * feed instead of a foreign key.
 */
@Entity('occupancy_reports')
// Recent reports of a line and its trips, for the estimate
@Index('idx_occupancy_reports_route_id_reported_at', ['routeId', 'reportedAt'])
// Reports of a user, for the minimum interval and the data export
@Index('idx_occupancy_reports_user_id_reported_at', ['userId', 'reportedAt'])
@Check(
  'chk_occupancy_reports_trip',
  '("trip_source_id" IS NULL) = ("service_date" IS NULL)',
)
export class OccupancyReport {
  @PrimaryGeneratedColumn('uuid')
  reportId: string;

  /** Set to null when the account is purged; the report is kept. */
  @Column('uuid', { nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column('uuid')
  routeId: string;

  @ManyToOne(() => Route, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'route_id' })
  route: Route;

  /** trip_id in the GTFS feed. Null if the report is about the line. */
  @Column('text', { nullable: true })
  tripSourceId: string | null;

  /** Service date of the trip. Null if the report is about the line. */
  @Column('date', { nullable: true })
  serviceDate: string | null;

  /** Id in the realtime feed, as the user sent it. */
  @Column('text', { nullable: true })
  vehicleId: string | null;

  /** The stop the user reported from, if any. */
  @Column('uuid', { nullable: true })
  stopId: string | null;

  @ManyToOne(() => Stop, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'stop_id' })
  stop: Stop | null;

  @Column({
    type: 'enum',
    enum: TOccupancyLevel,
    enumName: 't_occupancy_level',
  })
  level: TOccupancyLevel;

  /** When the API received the report. */
  @Column('timestamptz')
  reportedAt: Date;
}
