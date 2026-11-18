import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { TIdentityProvider } from '../../enums';
import { User } from '../user/user.entity';

// An external account (Google) a user signs in with. Kept on soft delete,
// like the user's other rows.
@Entity('user_identities')
@Index('idx_user_identities_user_id', ['userId'])
export class UserIdentity {
  // Named, so that AuthService can tell an account already in use apart
  @PrimaryColumn({
    type: 'enum',
    enum: TIdentityProvider,
    enumName: 't_identity_provider',
    primaryKeyConstraintName: 'pk_user_identities',
  })
  provider: TIdentityProvider;

  /** The provider's stable id of the account (`sub`): emails change, it does not. */
  @PrimaryColumn('text', { primaryKeyConstraintName: 'pk_user_identities' })
  subject: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, (user) => user.identities, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}
