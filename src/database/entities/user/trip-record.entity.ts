import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TFrequentPlace, TimePreference, TTripKind } from '../../enums';
import { User } from './user.entity';

/**
 * A trip the user searched or started (US #30). Only kept for
 * TRIP_HISTORY_DAYS, to find the trips they make often.
 */
@Entity('trip_records')
@Index('idx_trip_records_user_id_planned_at', ['userId', 'plannedAt'])
@Index('idx_trip_records_planned_at', ['plannedAt'])
export class TripRecord {
  @PrimaryGeneratedColumn('uuid')
  tripRecordId: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_trip_records_user_id',
  })
  user: User;

  @Column({ type: 'enum', enum: TTripKind, enumName: 't_trip_kind' })
  kind: TTripKind;

  @Column('text')
  originName: string;

  @Column('double precision')
  originLat: number;

  @Column('double precision')
  originLon: number;

  @Column('text')
  destinationName: string;

  @Column({
    type: 'enum',
    enum: TFrequentPlace,
    enumName: 't_frequent_place',
    default: TFrequentPlace.CUSTOM,
  })
  destinationType: TFrequentPlace;

  @Column('double precision')
  destinationLat: number;

  @Column('double precision')
  destinationLon: number;

  /** Whether `plannedAt` is the arrival or the departure. */
  @Column({
    type: 'enum',
    enum: TimePreference,
    enumName: 't_time_preference',
  })
  timeMode: TimePreference;

  @Column('timestamptz')
  plannedAt: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
