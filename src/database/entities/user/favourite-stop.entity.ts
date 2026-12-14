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
import { Stop } from '../gtfs/stop.entity';
import { User } from './user.entity';

export const FAVOURITE_STOPS_PK = 'pk_favourite_stops_user_id_stop_id';

// Deleting the stop deletes the favourite: there is nothing left to show.
@Entity('favourite_stops')
@Index('idx_favourite_stops_stop_id', ['stopId'])
@Check('chk_favourite_stops_color_range', '"color" BETWEEN 0 AND 4294967295')
export class FavouriteStop {
  @PrimaryColumn('uuid', { primaryKeyConstraintName: FAVOURITE_STOPS_PK })
  userId: string;

  @PrimaryColumn('uuid', { primaryKeyConstraintName: FAVOURITE_STOPS_PK })
  stopId: string;

  @ManyToOne(() => User, (user) => user.favouriteStops, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Stop, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stop_id' })
  stop: Stop;

  /** Name the user gave it. */
  @Column('text')
  name: string;

  /** 0xRRGGBBAA */
  @Column('bigint', { transformer: colorTransformer })
  color: number;
}
