import type { Point } from 'geojson';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Agency } from './agency.entity';

@Entity('stops')
@Unique('uq_stops_agency_id_source_id', ['agencyId', 'sourceId'])
export class Stop {
  @PrimaryGeneratedColumn('uuid')
  stopId: string;

  @Index('idx_stops_geom', { spatial: true })
  @Column({ type: 'geography', spatialFeatureType: 'Point', srid: 4326 })
  geom: Point;

  @Column('uuid')
  agencyId: string;

  @ManyToOne(() => Agency, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agency_id' })
  agency: Agency;

  /** Original id in the GTFS feed. */
  @Column('text')
  sourceId: string;

  @Column('text', { nullable: true })
  stopCode: string | null;

  @Column('text', { nullable: true })
  stopName: string | null;

  @Column('text', { nullable: true })
  stopDesc: string | null;

  @Column('boolean', { nullable: true })
  isWheelchairBoarding: boolean | null;
}
