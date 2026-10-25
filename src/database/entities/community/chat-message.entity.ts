import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Route } from '../gtfs/route.entity';
import { Stop } from '../gtfs/stop.entity';
import { User } from '../user/user.entity';

// A message belongs to exactly one chat: a route's or a stop's.
@Entity('chat_messages')
@Index('idx_chat_messages_route_id_created_at', ['routeId', 'createdAt'])
@Index('idx_chat_messages_stop_id_created_at', ['stopId', 'createdAt'])
@Check('chk_chat_messages_target', 'num_nonnulls("route_id", "stop_id") = 1')
export class ChatMessage {
  @PrimaryGeneratedColumn('uuid')
  messageId: string;

  @Column('uuid')
  userId: string;

  /** null when loaded for a soft-deleted user, although userId is set. */
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column('uuid', { nullable: true })
  routeId: string | null;

  @ManyToOne(() => Route, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'route_id' })
  route: Route | null;

  @Column('uuid', { nullable: true })
  stopId: string | null;

  @ManyToOne(() => Stop, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stop_id', referencedColumnName: 'locationId' })
  stop: Stop | null;

  @Column('text')
  content: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
