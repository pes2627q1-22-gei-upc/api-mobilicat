import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TimePreference } from '../../enums';
import { PersonalizedRoute } from '../route/personalized-route.entity';
import { User } from './user.entity';

@Entity('favourite_routes')
@Index('idx_favourite_routes_user_id', ['userId'])
export class FavouriteRoute {
  @PrimaryGeneratedColumn('uuid')
  favouriteRouteId: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, (user) => user.favouriteRoutes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column('uuid')
  personalizedRouteId: string;

  @ManyToOne(() => PersonalizedRoute, (route) => route.favouriteRoutes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'personalized_route_id' })
  personalizedRoute: PersonalizedRoute;

  @Column('text')
  name: string;

  @Column('boolean', { default: false })
  monday: boolean;

  @Column('boolean', { default: false })
  tuesday: boolean;

  @Column('boolean', { default: false })
  wednesday: boolean;

  @Column('boolean', { default: false })
  thursday: boolean;

  @Column('boolean', { default: false })
  friday: boolean;

  @Column('boolean', { default: false })
  saturday: boolean;

  @Column('boolean', { default: false })
  sunday: boolean;

  @Column('time')
  targetTime: string;

  @Column({
    type: 'enum',
    enum: TimePreference,
    enumName: 't_time_preference',
  })
  timePreference: TimePreference;
}
