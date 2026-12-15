import type { Point } from 'geojson';
import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TPlace, TStretchMode } from '../../enums';
import { DockingStation } from '../gbfs/docking-station.entity';
import { Route } from '../gtfs/route.entity';
import { Stop } from '../gtfs/stop.entity';
import { StopTime } from '../gtfs/stop-time.entity';
import { PersonalizedRoute } from './personalized-route.entity';

// One table for every kind of stretch, with `mode` as the discriminator.
// PUBLIC_TRANSPORT stretches go between two stop times of the same trip, or,
// as trips are not synced from OTP, between two stops (type STOP) of the line
// in route_id. The others go between two places: each end has its type, the point it had when
// the route was saved and, for a stop or docking station, a link to it.
// PARKING ends only keep their point: there are no parking features yet.
//
// Deleting a stop or docking station deletes every personalized route with a
// stretch that starts or ends there (and so the favourite routes). A foreign key can only delete the stretch, so the triggers of
// migration MakePlacesSelfContained do it; the foreign keys (NO ACTION) only
// make sure no stretch is left pointing at nothing.
@Entity('stretches')
@Index('idx_stretches_from_stop_id', ['fromStopId'], {
  where: '"from_stop_id" IS NOT NULL',
})
@Index('idx_stretches_to_stop_id', ['toStopId'], {
  where: '"to_stop_id" IS NOT NULL',
})
@Index('idx_stretches_from_station_id', ['fromStationId'], {
  where: '"from_station_id" IS NOT NULL',
})
@Index('idx_stretches_to_station_id', ['toStationId'], {
  where: '"to_station_id" IS NOT NULL',
})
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
  `("mode" = 'PUBLIC_TRANSPORT' AND (
     ("trip_id" IS NOT NULL AND "from_stop_sequence" IS NOT NULL
     AND "to_stop_sequence" IS NOT NULL AND "from_type" IS NULL AND "to_type" IS NULL
     AND "from_geom" IS NULL AND "to_geom" IS NULL)
     OR
     ("trip_id" IS NULL AND "from_stop_sequence" IS NULL
     AND "to_stop_sequence" IS NULL AND "from_type" IS NOT NULL AND "to_type" IS NOT NULL
     AND "from_geom" IS NOT NULL AND "to_geom" IS NOT NULL AND "from_type" = 'STOP' AND "to_type" = 'STOP')))
   OR
   ("mode" <> 'PUBLIC_TRANSPORT' AND "route_id" IS NULL AND "trip_id" IS NULL AND "from_stop_sequence" IS NULL
     AND "to_stop_sequence" IS NULL AND "from_type" IS NOT NULL AND "to_type" IS NOT NULL
     AND "from_geom" IS NOT NULL AND "to_geom" IS NOT NULL)`,
)
// Exactly the link its type asks for: none for PARKING and LOCATION (and for
// public transport, whose type is null)
@Check(
  'chk_stretches_from_place',
  `("from_stop_id" IS NOT NULL) = COALESCE("from_type" = 'STOP', false)
   AND ("from_station_id" IS NOT NULL) = COALESCE("from_type" = 'STATION', false)`,
)
@Check(
  'chk_stretches_to_place',
  `("to_stop_id" IS NOT NULL) = COALESCE("to_type" = 'STOP', false)
   AND ("to_station_id" IS NOT NULL) = COALESCE("to_type" = 'STATION', false)`,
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

  @Column({
    type: 'enum',
    enum: TPlace,
    enumName: 't_place',
    nullable: true,
  })
  fromType: TPlace | null;

  @Column({
    type: 'geography',
    spatialFeatureType: 'Point',
    srid: 4326,
    nullable: true,
  })
  fromGeom: Point | null;

  @Column('uuid', { nullable: true })
  fromStopId: string | null;

  @ManyToOne(() => Stop, { onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'from_stop_id' })
  fromStop: Stop | null;

  @Column('uuid', { nullable: true })
  fromStationId: string | null;

  @ManyToOne(() => DockingStation, { onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'from_station_id' })
  fromStation: DockingStation | null;

  @Column({
    type: 'enum',
    enum: TPlace,
    enumName: 't_place',
    nullable: true,
  })
  toType: TPlace | null;

  @Column({
    type: 'geography',
    spatialFeatureType: 'Point',
    srid: 4326,
    nullable: true,
  })
  toGeom: Point | null;

  @Column('uuid', { nullable: true })
  toStopId: string | null;

  @ManyToOne(() => Stop, { onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'to_stop_id' })
  toStop: Stop | null;

  @Column('uuid', { nullable: true })
  toStationId: string | null;

  @ManyToOne(() => DockingStation, { onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'to_station_id' })
  toStation: DockingStation | null;

  /** Line of a public transport stretch between stops; null otherwise. */
  @Column('uuid', { nullable: true })
  routeId: string | null;

  @ManyToOne(() => Route, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'route_id' })
  route: Route | null;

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
