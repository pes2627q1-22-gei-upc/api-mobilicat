import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TArrivalMatchMethod, TArrivalReportStatus } from '../../enums';
import { Route } from '../gtfs/route.entity';
import { Stop } from '../gtfs/stop.entity';
import { User } from '../user/user.entity';

/**
 * "A vehicle of this line has just arrived at this stop", reported by a user
 * and tied to the call (trip + service date + stop) it most likely was. The
 * reports become the community GTFS-RT feed that OTP reads.
 *
 * Trips are not synced from OTP, so the call is kept with the ids of the GTFS
 * feed (`tripSourceId`, `stopSequence`) instead of a foreign key.
 */
@Entity('arrival_reports')
// A user reports each call once
@Index(
  'uq_arrival_reports_user_call',
  ['userId', 'routeId', 'tripSourceId', 'serviceDate', 'stopSequence'],
  { unique: true },
)
// Reports of a stop, to tie a new report to a call
@Index('idx_arrival_reports_stop_id_observed_at', ['stopId', 'observedAt'])
// Recent reports, for the feed
@Index('idx_arrival_reports_observed_at', ['observedAt'])
// Reports of a user, for the rate limit and the data export
@Index('idx_arrival_reports_user_id_created_at', ['userId', 'createdAt'])
// Reports still to be added to the delay history
@Index(
  'idx_arrival_reports_not_in_delay_history',
  ['routeId', 'tripSourceId', 'serviceDate', 'stopSequence'],
  { where: 'NOT "in_delay_history"' },
)
@Check('chk_arrival_reports_stop_sequence_nonneg', '"stop_sequence" >= 0')
@Check(
  'chk_arrival_reports_departure_after_arrival',
  '"scheduled_departure_at" >= "scheduled_at"',
)
export class ArrivalReport {
  @PrimaryGeneratedColumn('uuid')
  reportId: string;

  /** Set to null when the account is purged; the report is kept. */
  @Column('uuid', { nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  /** The line, as the user sent it. */
  @Column('uuid')
  routeId: string;

  @ManyToOne(() => Route, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'route_id' })
  route: Route;

  /** The stop, as the user sent it. */
  @Column('uuid')
  stopId: string;

  @ManyToOne(() => Stop, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stop_id', referencedColumnName: 'locationId' })
  stop: Stop;

  /** The direction, if the user sent it. */
  @Column('boolean', { nullable: true })
  directionId: boolean | null;

  /** trip_id of the matched trip in the GTFS feed of the agency. */
  @Column('text')
  tripSourceId: string;

  @Column('date')
  serviceDate: string;

  /** stop_sequence of the matched call in the GTFS feed. */
  @Column('integer')
  stopSequence: number;

  /** Scheduled arrival of the matched call. */
  @Column('timestamptz')
  scheduledAt: Date;

  /**
   * Scheduled departure of the matched call: later than the arrival where
   * the vehicle waits at the stop.
   */
  @Column('timestamptz')
  scheduledDepartureAt: Date;

  /**
   * The agency's own prediction for the call when it was reported, from its
   * realtime feed (not from OTP, which already has the reports in it). Null
   * if the agency has no realtime.
   */
  @Column('timestamptz', { nullable: true })
  officialExpectedAt: Date | null;

  /** When the API received the report. */
  @Column('timestamptz')
  observedAt: Date;

  /** Vehicle of the matched trip according to the official feed. */
  @Column('text', { nullable: true })
  vehicleId: string | null;

  /** The vehicle as the user named it (e.g. AMB fleet number). */
  @Column('text', { nullable: true })
  reportedVehicleLabel: string | null;

  @Column({
    type: 'enum',
    enum: TArrivalMatchMethod,
    enumName: 't_arrival_match_method',
  })
  matchMethod: TArrivalMatchMethod;

  /** Another call was expected within the tie window: it may be that one. */
  @Column('boolean', { default: false })
  isAmbiguous: boolean;

  @Column({
    type: 'enum',
    enum: TArrivalReportStatus,
    enumName: 't_arrival_report_status',
    default: TArrivalReportStatus.PENDING,
  })
  status: TArrivalReportStatus;

  /** Already taken into account in the delay history (CommunityDelaysService). */
  @Column('boolean', { default: false })
  inDelayHistory: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
