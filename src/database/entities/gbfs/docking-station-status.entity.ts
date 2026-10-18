import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { TStatus } from '../../enums';
import { DockingStation } from './docking-station.entity';

@Entity('docking_station_statuses')
@Check(
  'chk_docking_station_statuses_num_bikes_available_nonneg',
  '"num_bikes_available" >= 0',
)
@Check(
  'chk_docking_station_statuses_num_bikes_disabled_nonneg',
  '"num_bikes_disabled" >= 0',
)
@Check(
  'chk_docking_station_statuses_num_docks_available_nonneg',
  '"num_docks_available" >= 0',
)
@Check(
  'chk_docking_station_statuses_num_docks_disabled_nonneg',
  '"num_docks_disabled" >= 0',
)
export class DockingStationStatus {
  @PrimaryColumn('uuid')
  locationId: string;

  @PrimaryColumn('timestamptz')
  lastReported: Date;

  @ManyToOne(() => DockingStation, (station) => station.statuses, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'location_id' })
  dockingStation: DockingStation;

  @Column('integer')
  numBikesAvailable: number;

  @Column('integer', { nullable: true })
  numBikesDisabled: number | null;

  @Column('integer')
  numDocksAvailable: number;

  @Column('integer', { nullable: true })
  numDocksDisabled: number | null;

  @Column('jsonb')
  vehicleTypesAvailable: Record<string, number>;

  @Column('jsonb')
  vehicleDocksAvailable: Record<string, number>;

  @Column({ type: 'enum', enum: TStatus, enumName: 't_status' })
  status: TStatus;

  @Column('boolean')
  isInstalled: boolean;

  @Column('boolean')
  isRenting: boolean;

  @Column('boolean')
  isReturning: boolean;
}
