import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../user/user.entity';
import { BlockAppeal } from './block-appeal.entity';

// A block of an account: it cannot write in the chats nor report incidents or
// content. Rows stay as history. A block is in force while it is not lifted
// and its end, if it has one, has not come (see BlocksService.findActive).
@Entity('user_blocks')
@Index('uq_user_blocks_user_id_not_lifted', ['userId'], {
  unique: true,
  where: '"lifted_at" IS NULL',
})
@Index('idx_user_blocks_user_id', ['userId'])
@Check(
  'chk_user_blocks_time_order',
  '"blocked_until" IS NULL OR "blocked_until" > "blocked_at"',
)
export class UserBlock {
  @PrimaryGeneratedColumn('uuid')
  blockId: string;

  @Column('uuid')
  userId: string;

  /** null when loaded for a soft-deleted user, although userId is set. */
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  /** Written by the administrator. The user sees it. */
  @Column('text', { nullable: true })
  reason: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  blockedAt: Date;

  /** Null: until an administrator lifts it. */
  @Column('timestamptz', { nullable: true })
  blockedUntil: Date | null;

  @Column('uuid', { nullable: true })
  blockedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'blocked_by_id' })
  blockedBy: User | null;

  @Column('timestamptz', { nullable: true })
  liftedAt: Date | null;

  @OneToMany(() => BlockAppeal, (appeal) => appeal.block)
  appeals: BlockAppeal[];
}
