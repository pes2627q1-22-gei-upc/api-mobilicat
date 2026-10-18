import {
  Check,
  Column,
  Entity,
  Index,
  type IndexOptions,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TTransfer } from '../../enums';
import { Route } from './route.entity';
import { Stop } from './stop.entity';
import { Trip } from './trip.entity';

// TypeORM cannot declare NULLS NOT DISTINCT, so uq_transfers_ids is created
// by hand in the InitSchema migration and skipped by the schema sync. The
// cast is needed because TypeORM only types `synchronize` on the
// `@Index(name, options)` overload, although it reads it in every form.
@Entity('transfers')
@Index(
  'uq_transfers_ids',
  [
    'fromStopId',
    'toStopId',
    'fromRouteId',
    'toRouteId',
    'fromTripId',
    'toTripId',
  ],
  { unique: true, synchronize: false } as IndexOptions,
)
@Check(
  'chk_transfers_min_time',
  `"transfer_type" <> 'MIN_TIME' OR "min_transfer_time" IS NOT NULL`,
)
@Check('chk_transfers_min_transfer_time_nonneg', '"min_transfer_time" >= 0')
export class Transfer {
  @PrimaryGeneratedColumn('uuid')
  transferId: string;

  @Column('uuid')
  fromStopId: string;

  @ManyToOne(() => Stop, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'from_stop_id', referencedColumnName: 'locationId' })
  fromStop: Stop;

  @Column('uuid')
  toStopId: string;

  @ManyToOne(() => Stop, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'to_stop_id', referencedColumnName: 'locationId' })
  toStop: Stop;

  @Column('uuid', { nullable: true })
  fromRouteId: string | null;

  @ManyToOne(() => Route, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'from_route_id' })
  fromRoute: Route | null;

  @Column('uuid', { nullable: true })
  toRouteId: string | null;

  @ManyToOne(() => Route, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'to_route_id' })
  toRoute: Route | null;

  @Column('uuid', { nullable: true })
  fromTripId: string | null;

  @ManyToOne(() => Trip, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'from_trip_id' })
  fromTrip: Trip | null;

  @Column('uuid', { nullable: true })
  toTripId: string | null;

  @ManyToOne(() => Trip, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'to_trip_id' })
  toTrip: Trip | null;

  @Column({ type: 'enum', enum: TTransfer, enumName: 't_transfer' })
  transferType: TTransfer;

  /** Seconds. */
  @Column('integer', { nullable: true })
  minTransferTime: number | null;
}
