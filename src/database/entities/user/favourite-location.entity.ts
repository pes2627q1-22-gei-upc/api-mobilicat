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
import { Location } from '../location/location.entity';
import { User } from './user.entity';

@Entity('favourite_locations')
@Unique('uq_favourite_locations_user_id_location_id', ['userId', 'locationId'])
@Check(
  'chk_favourite_locations_color_range',
  '"color" BETWEEN 0 AND 4294967295',
)
export class FavouriteLocation {
  @PrimaryGeneratedColumn('uuid')
  favLocId: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, (user) => user.favouriteLocations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column('uuid')
  locationId: string;

  @ManyToOne(() => Location, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'location_id' })
  location: Location;

  @Column('text')
  name: string;

  /** 0xRRGGBBAA */
  @Column('bigint', { transformer: colorTransformer })
  color: number;
}
