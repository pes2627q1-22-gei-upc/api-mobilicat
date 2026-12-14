import type { Point } from 'geojson';
import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Agency } from '../gtfs/agency.entity';
import { DockingStationStatus } from './docking-station-status.entity';

@Entity('docking_stations')
@Unique('uq_docking_stations_agency_id_source_id', ['agencyId', 'sourceId'])
@Check('chk_docking_stations_capacity_nonneg', '"capacity" >= 0')
export class DockingStation {
  @PrimaryGeneratedColumn('uuid')
  stationId: string;

  @Index('idx_docking_stations_geom', { spatial: true })
  @Column({ type: 'geography', spatialFeatureType: 'Point', srid: 4326 })
  geom: Point;

  @Column('uuid')
  agencyId: string;

  @ManyToOne(() => Agency, (agency) => agency.dockingStations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'agency_id' })
  agency: Agency;

  /** `station_id` in the GBFS feed. */
  @Column('text')
  sourceId: string;

  @Column('text')
  name: string;

  @Column('text', { nullable: true })
  shortName: string | null;

  @Column('integer', { nullable: true })
  capacity: number | null;

  @Column('boolean', { default: false })
  isChargingStation: boolean;

  @OneToMany(() => DockingStationStatus, (status) => status.dockingStation)
  statuses: DockingStationStatus[];
}
