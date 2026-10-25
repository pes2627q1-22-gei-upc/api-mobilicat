import type { LineString } from 'geojson';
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

@Entity('shapes')
@Unique('uq_shapes_agency_id_source_id', ['agencyId', 'sourceId'])
export class Shape {
  @PrimaryGeneratedColumn('uuid')
  shapeId: string;

  @Column('uuid')
  agencyId: string;

  @ManyToOne(() => Agency, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agency_id' })
  agency: Agency;

  @Column('text')
  sourceId: string;

  @Index('idx_shapes_geom', { spatial: true })
  @Column({ type: 'geography', spatialFeatureType: 'LineString', srid: 4326 })
  geom: LineString;
}
