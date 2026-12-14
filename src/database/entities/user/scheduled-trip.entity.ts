import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TimePreference, TRecurrence } from '../../enums';
import { FavouriteRoute } from './favourite-route.entity';
import { User } from './user.entity';

// The rule of a trip, not its days: the app works them out. Dates and times
// are local (Europe/Madrid), so a clock change does not move the trip.
@Entity('scheduled_trips')
@Index('idx_scheduled_trips_user_id', ['userId'])
@Check(
  'chk_scheduled_trips_weekdays',
  `("recurrence" = 'WEEKLY') = ("monday" OR "tuesday" OR "wednesday" OR "thursday" OR "friday" OR "saturday" OR "sunday")`,
)
@Check(
  'chk_scheduled_trips_origin_point',
  '("origin_lat" IS NULL) = ("origin_lon" IS NULL)',
)
@Check(
  'chk_scheduled_trips_destination_point',
  '("destination_lat" IS NULL) = ("destination_lon" IS NULL)',
)
@Check('chk_scheduled_trips_alert_pos', '"alert_minutes_before" > 0')
@Check('chk_scheduled_trips_duration_pos', '"duration_minutes" > 0')
export class ScheduledTrip {
  @PrimaryGeneratedColumn('uuid')
  scheduledTripId: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  /** Saved route it comes from. The trip outlives it. */
  @Column('uuid', { nullable: true })
  favouriteRouteId: string | null;

  @ManyToOne(() => FavouriteRoute, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'favourite_route_id' })
  favouriteRoute: FavouriteRoute | null;

  @Column('text')
  name: string;

  @Column('text')
  originName: string;

  @Column('double precision', { nullable: true })
  originLat: number | null;

  @Column('double precision', { nullable: true })
  originLon: number | null;

  @Column('text')
  destinationName: string;

  @Column('double precision', { nullable: true })
  destinationLat: number | null;

  @Column('double precision', { nullable: true })
  destinationLon: number | null;

  /** Whether `time` is the arrival or the departure. */
  @Column({
    type: 'enum',
    enum: TimePreference,
    enumName: 't_time_preference',
  })
  timeMode: TimePreference;

  /** Read by TypeORM as 'HH:MM:SS'. */
  @Column('time')
  time: string;

  /** Read by TypeORM as 'YYYY-MM-DD'. */
  @Column('date')
  startDate: string;

  @Column({ type: 'enum', enum: TRecurrence, enumName: 't_recurrence' })
  recurrence: TRecurrence;

  @Column('boolean', { default: false })
  monday: boolean;

  @Column('boolean', { default: false })
  tuesday: boolean;

  @Column('boolean', { default: false })
  wednesday: boolean;

  @Column('boolean', { default: false })
  thursday: boolean;

  @Column('boolean', { default: false })
  friday: boolean;

  @Column('boolean', { default: false })
  saturday: boolean;

  @Column('boolean', { default: false })
  sunday: boolean;

  /** Minutes before leaving. Null without an alert. */
  @Column('integer', { nullable: true })
  alertMinutesBefore: number | null;

  /** Expected length of the trip. */
  @Column('integer', { nullable: true })
  durationMinutes: number | null;

  /** Whether the user wants it in their Google Calendar. */
  @Column('boolean', { default: false })
  syncToGoogle: boolean;

  /** Event of Google Calendar. Null until it is written there. */
  @Column('text', { nullable: true })
  googleEventId: string | null;
}
