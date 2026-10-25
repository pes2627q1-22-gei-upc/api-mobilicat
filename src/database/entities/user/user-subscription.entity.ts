import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TSubscription } from '../../enums';
import { Agency } from '../gtfs/agency.entity';
import { User } from './user.entity';

@Entity('user_subscriptions')
@Index('idx_user_subscriptions_user_id', ['userId'])
@Check('chk_user_subscriptions_zones_nonneg', '"zones" >= 0')
export class UserSubscription {
  @PrimaryGeneratedColumn('uuid')
  subscriptionId: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, (user) => user.subscriptions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column('uuid', { nullable: true })
  agencyId: string | null;

  @ManyToOne(() => Agency, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'agency_id' })
  agency: Agency | null;

  @Column({ type: 'enum', enum: TSubscription, enumName: 't_subscription' })
  type: TSubscription;

  /** T-mobilitat fare zones. */
  @Column('integer', { nullable: true })
  zones: number | null;

  @Column('date', { nullable: true })
  validUntil: string | null;
}
