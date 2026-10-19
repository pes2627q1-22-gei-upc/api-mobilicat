import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TStretchMode } from '../../enums';
import { StopTime } from '../gtfs/stop-time.entity';
import { Location } from '../location/location.entity';
import { PersonalizedRoute } from './personalized-route.entity';

// One table for every kind of stretch, with `mode` as the discriminator.
// PUBLIC_TRANSPORT stretches go between two stop times of the same trip; the
// others go between two locations (docking stations for BIKE and parkings for
// CAR are checked by the service layer).
@Entity('stretches')
@Unique('uq_stretches_personalized_route_id_sequence', [
  'personalizedRouteId',
  'sequence',
])
@Check('chk_stretches_sequence_nonneg', '"sequence" >= 0')
@Check('chk_stretches_median_time_nonneg', '"median_time" >= 0')
@Check('chk_stretches_from_stop_sequence_nonneg', '"from_stop_sequence" >= 0')
@Check('chk_stretches_to_stop_sequence_nonneg', '"to_stop_sequence" >= 0')
@Check('chk_stretches_fiability_range', '"fiability" BETWEEN 0 AND 1')
@Check(
  'chk_stretches_mode_fields',
  `("mode" = 'PUBLIC_TRANSPORT' AND "trip_id" IS NOT NULL AND "from_stop_sequence" IS NOT NULL
     AND "to_stop_sequence" IS NOT NULL AND "from_location_id" IS NULL AND "to_location_id" IS NULL)
   OR
   ("mode" <> 'PUBLIC_TRANSPORT' AND "trip_id" IS NULL AND "from_stop_sequence" IS NULL
     AND "to_stop_sequence" IS NULL AND "from_location_id" IS NOT NULL AND "to_location_id" IS NOT NULL)`,
)
@Check(
  'chk_stretches_stop_order',
  '"from_stop_sequence" IS NULL OR "from_stop_sequence" < "to_stop_sequence"',
)
export class Stretch {
  @PrimaryGeneratedColumn('uuid')
  stretchId: string;

  @Column('uuid')
  personalizedRouteId: string;

  @ManyToOne(() => PersonalizedRoute, (route) => route.stretches, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'personalized_route_id' })
  personalizedRoute: PersonalizedRoute;

  /** Position of the stretch within its route. */
  @Column('integer')
  sequence: number;

  @Column({ type: 'enum', enum: TStretchMode, enumName: 't_stretch_mode' })
  mode: TStretchMode;

  @Column('time')
  startTime: string;

  @Column('time')
  endTime: string;

  /** Seconds. */
  @Column('integer')
  medianTime: number;

  /** Between 0 and 1. */
  @Column('real')
  fiability: number;

  @Column('uuid', { nullable: true })
  fromLocationId: string | null;

  @ManyToOne(() => Location, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'from_location_id' })
  fromLocation: Location | null;

  @Column('uuid', { nullable: true })
  toLocationId: string | null;

  @ManyToOne(() => Location, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'to_location_id' })
  toLocation: Location | null;

  // fromStopTime and toStopTime share trip_id, so write these scalar columns
  // instead of assigning the relations.
  @Column('uuid', { nullable: true })
  tripId: string | null;

  @Column('integer', { nullable: true })
  fromStopSequence: number | null;

  @Column('integer', { nullable: true })
  toStopSequence: number | null;

  @ManyToOne(() => StopTime, { onDelete: 'RESTRICT' })
  @JoinColumn([
    { name: 'trip_id', referencedColumnName: 'tripId' },
    { name: 'from_stop_sequence', referencedColumnName: 'stopSequence' },
  ])
  fromStopTime: StopTime | null;

  @ManyToOne(() => StopTime, { onDelete: 'RESTRICT' })
  @JoinColumn([
    { name: 'trip_id', referencedColumnName: 'tripId' },
    { name: 'to_stop_sequence', referencedColumnName: 'stopSequence' },
  ])
  toStopTime: StopTime | null;
}
