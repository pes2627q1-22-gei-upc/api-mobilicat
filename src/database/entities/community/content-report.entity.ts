import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TReportReason, TReportStatus, TReportTarget } from '../../enums';
import { Route } from '../gtfs/route.entity';
import { User } from '../user/user.entity';

// A user's report of a chat message or of an incident. It keeps a copy of
// what was reported, with no FK to it: its author can delete the content
// before an administrator sees the report.
@Entity('content_reports')
@Index(
  'uq_content_reports_reporter_target',
  ['reporterId', 'targetType', 'targetId'],
  { unique: true },
)
@Index('idx_content_reports_target', ['targetType', 'targetId'])
@Index('idx_content_reports_status_created_at', ['status', 'createdAt'])
@Index('idx_content_reports_author_id', ['authorId'])
export class ContentReport {
  @PrimaryGeneratedColumn('uuid')
  reportId: string;

  /** Who reports. */
  @Column('uuid')
  reporterId: string;

  /** null when loaded for a soft-deleted user, although the id is set. */
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reporter_id' })
  reporter: User | null;

  @Column({
    type: 'enum',
    enum: TReportTarget,
    enumName: 't_report_target',
  })
  targetType: TReportTarget;

  /** A chat_messages.message_id or an incidents.incident_id. */
  @Column('uuid')
  targetId: string;

  /** What it said when it was reported. */
  @Column('text')
  content: string;

  /** Who wrote it. Null for an incident without a user. */
  @Column('uuid', { nullable: true })
  authorId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'author_id' })
  author: User | null;

  /** The line of the chat or of the incident. */
  @Column('uuid', { nullable: true })
  routeId: string | null;

  @ManyToOne(() => Route, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'route_id' })
  route: Route | null;

  @Column({
    type: 'enum',
    enum: TReportReason,
    enumName: 't_report_reason',
  })
  reason: TReportReason;

  @Column('text', { nullable: true })
  comment: string | null;

  @Column({
    type: 'enum',
    enum: TReportStatus,
    enumName: 't_report_status',
    default: TReportStatus.PENDING,
  })
  status: TReportStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column('timestamptz', { nullable: true })
  resolvedAt: Date | null;

  /** The administrator who decided. */
  @Column('uuid', { nullable: true })
  resolvedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resolved_by_id' })
  resolvedBy: User | null;
}
