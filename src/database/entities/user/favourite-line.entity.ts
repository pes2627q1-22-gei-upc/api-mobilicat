import { Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Route } from '../gtfs/route.entity';
import { User } from './user.entity';

@Entity('favourite_lines')
export class FavouriteLine {
  @PrimaryColumn('uuid')
  userId: string;

  @PrimaryColumn('uuid')
  routeId: string;

  @ManyToOne(() => User, (user) => user.favouriteLines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Route, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'route_id' })
  route: Route;
}
