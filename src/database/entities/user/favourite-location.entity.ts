import type { Point } from 'geojson';
import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { colorTransformer } from '../../transformers/color.transformer';
import { User } from './user.entity';

export const UNIQUE_FAVOURITE_LOCATION_POINT =
  'uq_favourite_locations_user_id_geom';

// A point on the map (home, work…) that is not a stop or a station. The point
// is stored here: it belongs to this favourite only. Equality of geography is
// exact, so the unique constraint only rejects the very same coordinates.
@Entity('favourite_locations')
@Unique(UNIQUE_FAVOURITE_LOCATION_POINT, ['userId', 'geom'])
@Check(
  'chk_favourite_locations_color_range',
  '"color" BETWEEN 0 AND 4294967295',
)
export class FavouriteLocation {
  @PrimaryGeneratedColumn('uuid')
  favouriteLocationId: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, (user) => user.favouriteLocations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'geography', spatialFeatureType: 'Point', srid: 4326 })
  geom: Point;

  /** Name the user gave it, e.g. "Home". */
  @Column('text')
  name: string;

  /** 0xRRGGBBAA */
  @Column('bigint', { transformer: colorTransformer })
  color: number;
}
