import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TDataSource } from '../../enums';
import { StopTime } from '../gtfs/stop-time.entity';
import { User } from '../user/user.entity';

// History of arrivals (official and reported by users) behind the predictions.
@Entity('arrival_observations')
@Index('idx_arrival_observations_trip_id_stop_sequence_service_date', [
  'tripId',
  'stopSequence',
  'serviceDate',
])
@Check('chk_arrival_observations_stop_sequence_nonneg', '"stop_sequence" >= 0')
@Check(
  'chk_arrival_observations_scheduled_time_nonneg',
  '"scheduled_time" >= 0',
)
export class ArrivalObservation {
  @PrimaryGeneratedColumn('uuid')
  observationId: string;

  @Column('uuid')
  tripId: string;

  @Column('integer')
  stopSequence: number;

  @ManyToOne(() => StopTime, { onDelete: 'CASCADE' })
  @JoinColumn([
    { name: 'trip_id', referencedColumnName: 'tripId' },
    { name: 'stop_sequence', referencedColumnName: 'stopSequence' },
  ])
  stopTime: StopTime;

  /** Set to null when the account is purged; the observation is kept. */
  @Column('uuid', { nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column('date')
  serviceDate: string;

  /** Service time: seconds since the start of the service day. */
  @Column('integer')
  scheduledTime: number;

  @Column('timestamptz')
  observedAt: Date;

  @Column({ type: 'enum', enum: TDataSource, enumName: 't_data_source' })
  source: TDataSource;

  @Column('boolean', { default: false })
  isValidated: boolean;
}
