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
import { TDataSource, TIncident, TIncidentValidation } from '../../enums';
import { Agency } from '../gtfs/agency.entity';
import { Route } from '../gtfs/route.entity';
import { Stop } from '../gtfs/stop.entity';
import { User } from '../user/user.entity';

@Entity('incidents')
@Index('idx_incidents_route_id', ['routeId'])
@Index('idx_incidents_stop_id', ['stopId'])
@Index('idx_incidents_starts_at', ['startsAt'])
@Index('idx_incidents_user_id', ['userId'])
@Check(
  'chk_incidents_time_order',
  '"ends_at" IS NULL OR "ends_at" >= "starts_at"',
)
export class Incident {
  @PrimaryGeneratedColumn('uuid')
  incidentId: string;

  @Column({ type: 'enum', enum: TIncident, enumName: 't_incident' })
  type: TIncident;

  @Column({ type: 'enum', enum: TDataSource, enumName: 't_data_source' })
  source: TDataSource;

  @Column('uuid', { nullable: true })
  agencyId: string | null;

  @ManyToOne(() => Agency, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agency_id' })
  agency: Agency | null;

  @Column('uuid', { nullable: true })
  routeId: string | null;

  @ManyToOne(() => Route, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'route_id' })
  route: Route | null;

  /** Set to null if the stop is deleted: the report is kept. */
  @Column('uuid', { nullable: true })
  stopId: string | null;

  @ManyToOne(() => Stop, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'stop_id' })
  stop: Stop | null;

  /** Reporting user. Set to null when the account is purged. */
  @Column('uuid', { nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column('text')
  description: string;

  @Column('timestamptz')
  startsAt: Date;

  @Column('timestamptz', { nullable: true })
  endsAt: Date | null;

  /** Decided by an administrator. Official incidents stay UNCONFIRMED. */
  @Column({
    type: 'enum',
    enum: TIncidentValidation,
    enumName: 't_incident_validation',
    default: TIncidentValidation.UNCONFIRMED,
  })
  validation: TIncidentValidation;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
