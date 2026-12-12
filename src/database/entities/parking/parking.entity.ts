import type { Point } from 'geojson';
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// No attributes of its own yet besides its point (team decision).
@Entity('parkings')
export class Parking {
  @PrimaryGeneratedColumn('uuid')
  parkingId: string;

  @Index('idx_parkings_geom', { spatial: true })
  @Column({ type: 'geography', spatialFeatureType: 'Point', srid: 4326 })
  geom: Point;
}
