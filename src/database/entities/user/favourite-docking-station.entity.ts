import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { colorTransformer } from '../../transformers/color.transformer';
import { DockingStation } from '../gbfs/docking-station.entity';
import { User } from './user.entity';

export const FAVOURITE_DOCKING_STATIONS_PK =
  'pk_favourite_docking_stations_user_id_station_id';

// Deleting the station deletes the favourite: there is nothing left to show.
@Entity('favourite_docking_stations')
@Index('idx_favourite_docking_stations_station_id', ['stationId'])
@Check(
  'chk_favourite_docking_stations_color_range',
  '"color" BETWEEN 0 AND 4294967295',
)
export class FavouriteDockingStation {
  @PrimaryColumn('uuid', {
    primaryKeyConstraintName: FAVOURITE_DOCKING_STATIONS_PK,
  })
  userId: string;

  @PrimaryColumn('uuid', {
    primaryKeyConstraintName: FAVOURITE_DOCKING_STATIONS_PK,
  })
  stationId: string;

  @ManyToOne(() => User, (user) => user.favouriteDockingStations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => DockingStation, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'station_id' })
  station: DockingStation;

  /** Name the user gave it. */
  @Column('text')
  name: string;

  /** 0xRRGGBBAA */
  @Column('bigint', { transformer: colorTransformer })
  color: number;
}
