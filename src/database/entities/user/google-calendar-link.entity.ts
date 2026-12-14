import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { User } from './user.entity';

// Permission a user gave us to write in their Google Calendar. It goes away
// when they disconnect it, when Google stops accepting it and when they
// delete the account (see UsersService.remove).
@Entity('google_calendar_links')
export class GoogleCalendarLink {
  @PrimaryColumn('uuid')
  userId: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  /** Encrypted with GOOGLE_TOKENS_KEY (see TokenCipher). */
  @Column('bytea')
  refreshToken: Buffer;

  /** Email of the Google account, to show it. Null if Google did not say. */
  @Column('text', { nullable: true })
  account: string | null;

  @Column('timestamptz')
  connectedAt: Date;
}
