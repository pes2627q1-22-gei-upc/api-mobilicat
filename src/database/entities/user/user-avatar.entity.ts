import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { User } from './user.entity';

// A separate table keeps the image out of every query that loads a user
/** The profile picture of a user. */
@Entity('user_avatars')
export class UserAvatar {
  @PrimaryColumn('uuid')
  userId: string;

  @OneToOne(() => User, (user) => user.avatar, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  /** image/jpeg, image/png or image/webp. */
  @Column('text')
  contentType: string;

  @Column('bytea')
  image: Buffer;

  /** Set on every upload. */
  @Column('timestamptz', { default: () => 'now()' })
  updatedAt: Date;
}
