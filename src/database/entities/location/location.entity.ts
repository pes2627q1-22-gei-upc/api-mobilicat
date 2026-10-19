import type { Point } from 'geojson';
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// stops, docking_stations and parkings share their primary key with this
// table (a row here first, then one in the specific table with the same id).
@Entity('locations')
export class Location {
  @PrimaryGeneratedColumn('uuid')
  locationId: string;

  @Index('idx_locations_geom', { spatial: true })
  @Column({ type: 'geography', spatialFeatureType: 'Point', srid: 4326 })
  geom: Point;
}
