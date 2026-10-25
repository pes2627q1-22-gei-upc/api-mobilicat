import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { TPlatform } from '../../enums';
import { User } from './user.entity';

@Entity('device_tokens')
@Index('idx_device_tokens_user_id', ['userId'])
export class DeviceToken {
  /** FCM registration token. */
  @PrimaryColumn('text')
  token: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, (user) => user.deviceTokens, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'enum', enum: TPlatform, enumName: 't_platform' })
  platform: TPlatform;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column('timestamptz', { default: () => 'now()' })
  lastSeenAt: Date;
}
