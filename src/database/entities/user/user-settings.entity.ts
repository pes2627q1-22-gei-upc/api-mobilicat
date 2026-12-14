import {
  Check,
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from './user.entity';

@Entity('user_settings')
@Check('chk_user_settings_departure_notice_nonneg', '"departure_notice" >= 0')
export class UserSettings {
  @PrimaryColumn('uuid')
  userId: string;

  @OneToOne(() => User, (user) => user.settings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column('text', { default: 'ca' })
  language: string;

  @Column('boolean', { default: false })
  vibrateOnArrival: boolean;

  @Column('boolean', { default: true })
  notifyIncidents: boolean;

  @Column('boolean', { default: true })
  notifyDeparture: boolean;

  /** Minutes before departure. */
  @Column('integer', { default: 10 })
  departureNotice: number;

  /** Without them, the trips of the user are not saved either (US #30). */
  @Column('boolean', { default: true })
  recommendationsEnabled: boolean;
}
