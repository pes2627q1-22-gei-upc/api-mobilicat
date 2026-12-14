import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import type {
  ActiveStretch,
  RouteAffectation,
} from '../../../modules/active-route/interfaces/active-route.interface';
import { User } from './user.entity';

/** The route a user is making now (US #50). At most one per user. */
@Entity('active_routes')
@Unique('uq_active_routes_user_id', ['userId'])
@Index('idx_active_routes_ends_at', ['endsAt'])
export class ActiveRoute {
  /** A new one each time the user starts a route. */
  @PrimaryColumn('uuid')
  activeRouteId: string;

  @Column('uuid')
  userId: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_active_routes_user_id',
  })
  user: User;

  @Column('text')
  destinationName: string;

  @Column('jsonb')
  stretches: ActiveStretch[];

  /** What affects the route, from the last check. */
  @Column('jsonb', { default: [] })
  affectations: RouteAffectation[];

  /** Keys of the affectations the user already knows. */
  @Column('text', { array: true, default: [] })
  notifiedKeys: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  startedAt: Date;

  /** Planned arrival. */
  @Column('timestamptz')
  endsAt: Date;
}
