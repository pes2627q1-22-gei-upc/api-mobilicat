import {
  Check,
  Column,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { FavouriteRoute } from '../user/favourite-route.entity';
import { Stretch } from './stretch.entity';

// No FK to users: a user reaches their routes through favourite_routes.
@Entity('personalized_routes')
@Check('chk_personalized_routes_median_offset_nonneg', '"median_offset" >= 0')
export class PersonalizedRoute {
  @PrimaryGeneratedColumn('uuid')
  personalizedRouteId: string;

  @Column('time')
  startTime: string;

  @Column('time')
  endTime: string;

  /** Seconds. */
  @Column('integer')
  medianOffset: number;

  /**
   * In route order by `sequence`. TypeORM does not sort relations, so load
   * them with `order: { stretches: { sequence: 'ASC' } }`.
   */
  @OneToMany(() => Stretch, (stretch) => stretch.personalizedRoute)
  stretches: Stretch[];

  @OneToMany(() => FavouriteRoute, (favourite) => favourite.personalizedRoute)
  favouriteRoutes: FavouriteRoute[];
}
