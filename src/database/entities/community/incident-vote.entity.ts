import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { TIncidentVote } from '../../enums';
import { User } from '../user/user.entity';
import { Incident } from './incident.entity';

const INCIDENT_VOTES_PK = 'pk_incident_votes_incident_id_user_id';

// The primary key allows one vote per user and incident
@Entity('incident_votes')
@Index('idx_incident_votes_user_id', ['userId'])
export class IncidentVote {
  @PrimaryColumn('uuid', { primaryKeyConstraintName: INCIDENT_VOTES_PK })
  incidentId: string;

  @PrimaryColumn('uuid', { primaryKeyConstraintName: INCIDENT_VOTES_PK })
  userId: string;

  @ManyToOne(() => Incident, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'incident_id' })
  incident: Incident;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'enum', enum: TIncidentVote, enumName: 't_incident_vote' })
  vote: TIncidentVote;

  /** When the user first voted; changing the vote keeps it. */
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
