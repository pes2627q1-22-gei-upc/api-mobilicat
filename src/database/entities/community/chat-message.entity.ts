import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Route } from '../gtfs/route.entity';
import { User } from '../user/user.entity';

// A message of the chat of a line. Stops have no chat.
@Entity('chat_messages')
@Index('idx_chat_messages_route_id_created_at', ['routeId', 'createdAt'])
export class ChatMessage {
  @PrimaryGeneratedColumn('uuid')
  messageId: string;

  @Column('uuid')
  userId: string;

  /** null when loaded for a soft-deleted user, although userId is set. */
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column('uuid')
  routeId: string;

  @ManyToOne(() => Route, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'route_id' })
  route: Route;

  @Column('text')
  content: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  /**
   * Set when its author deletes it. Queries leave it out from then on, but
   * the row stays for moderation and for the export of the user's data.
   */
  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}
