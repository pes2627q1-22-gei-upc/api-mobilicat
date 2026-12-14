import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { colorTransformer } from '../../transformers/color.transformer';
import { Route } from '../gtfs/route.entity';
import { User } from './user.entity';

export const FAVOURITE_LINES_PK = 'pk_favourite_lines_user_id_route_id';

@Entity('favourite_lines')
@Check('chk_favourite_lines_color_range', '"color" BETWEEN 0 AND 4294967295')
export class FavouriteLine {
  @PrimaryColumn('uuid', { primaryKeyConstraintName: FAVOURITE_LINES_PK })
  userId: string;

  @PrimaryColumn('uuid', { primaryKeyConstraintName: FAVOURITE_LINES_PK })
  routeId: string;

  @ManyToOne(() => User, (user) => user.favouriteLines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Route, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'route_id' })
  route: Route;

  /** Name the user gave it; the line's name by default. */
  @Column('text')
  name: string;

  /** 0xRRGGBBAA; the line's color by default. */
  @Column('bigint', { transformer: colorTransformer })
  color: number;
}
