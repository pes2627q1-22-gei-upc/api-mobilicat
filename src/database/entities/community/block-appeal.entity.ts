import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TAppealStatus } from '../../enums';
import { User } from '../user/user.entity';
import { UserBlock } from './user-block.entity';

// The request of a blocked user to be unblocked. One pending per block; after
// a refusal they can send another.
@Entity('block_appeals')
@Index('uq_block_appeals_block_id_pending', ['blockId'], {
  unique: true,
  where: `"status" = 'PENDING'`,
})
@Index('idx_block_appeals_block_id', ['blockId'])
export class BlockAppeal {
  @PrimaryGeneratedColumn('uuid')
  appealId: string;

  @Column('uuid')
  blockId: string;

  @ManyToOne(() => UserBlock, (block) => block.appeals, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'block_id' })
  block: UserBlock;

  @Column('text')
  message: string;

  @Column({
    type: 'enum',
    enum: TAppealStatus,
    enumName: 't_appeal_status',
    default: TAppealStatus.PENDING,
  })
  status: TAppealStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  /** Answer of the administrator. The user sees it. */
  @Column('text', { nullable: true })
  resolution: string | null;

  @Column('timestamptz', { nullable: true })
  resolvedAt: Date | null;

  @Column('uuid', { nullable: true })
  resolvedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resolved_by_id' })
  resolvedBy: User | null;
}
