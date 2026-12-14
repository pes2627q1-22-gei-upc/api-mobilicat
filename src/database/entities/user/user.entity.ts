import {
  Check,
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TRole } from '../../enums';
import { UserIdentity } from '../auth/user-identity.entity';
import { DeviceToken } from './device-token.entity';
import { FavouriteDockingStation } from './favourite-docking-station.entity';
import { FavouriteLine } from './favourite-line.entity';
import { FavouriteLocation } from './favourite-location.entity';
import { FavouriteRoute } from './favourite-route.entity';
import { FavouriteStop } from './favourite-stop.entity';
import { UserAvatar } from './user-avatar.entity';
import { UserSettings } from './user-settings.entity';
import { UserSubscription } from './user-subscription.entity';

// Only table with soft delete. Nickname and email are unique among active
// users only, so a deleted account does not block them. Dependent rows are
// kept on soft delete, except user_identities and device_tokens (see
// UsersService.remove); the FKs' onDelete applies when the user is purged.
@Entity('users')
@Index('uq_users_nickname', ['nickname'], {
  unique: true,
  where: '"deleted_at" IS NULL',
})
@Index('uq_users_email', ['email'], {
  unique: true,
  where: '"deleted_at" IS NULL',
})
@Check('chk_users_walking_speed_pos', '"walking_speed" > 0')
@Check('chk_users_biking_speed_pos', '"biking_speed" > 0')
export class User {
  @PrimaryGeneratedColumn('uuid')
  userId: string;

  /** Login name. */
  @Column('text')
  nickname: string;

  /** Stored in lowercase by the app. */
  @Column('text')
  email: string;

  @Column('text')
  preferredName: string;

  /** A few words about the user, shown in their profile. */
  @Column('text', { nullable: true })
  bio: string | null;

  /** Read by TypeORM as 'YYYY-MM-DD'. */
  @Column('date', { nullable: true })
  birthDate: string | null;

  /** Null for an account without a password (Google sign-in only). */
  @Column('bytea', { select: false, nullable: true })
  passwordSeed: Buffer | null;

  @Column('bytea', { select: false, nullable: true })
  passwordHash: Buffer | null;

  @Column('boolean', { default: false })
  isPremium: boolean;

  /** Changed only with the user:role script, never through the API. */
  @Column({
    type: 'enum',
    enum: TRole,
    enumName: 't_role',
    default: TRole.USER,
  })
  role: TRole;

  /** m/s */
  @Column('real', { default: 1.4 })
  walkingSpeed: number;

  /** m/s */
  @Column('real', { default: 4.5 })
  bikingSpeed: number;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;

  @OneToOne(() => UserSettings, (settings) => settings.user)
  settings: UserSettings | null;

  @OneToOne(() => UserAvatar, (avatar) => avatar.user)
  avatar: UserAvatar | null;

  @OneToMany(() => UserIdentity, (identity) => identity.user)
  identities: UserIdentity[];

  @OneToMany(() => DeviceToken, (deviceToken) => deviceToken.user)
  deviceTokens: DeviceToken[];

  @OneToMany(() => UserSubscription, (subscription) => subscription.user)
  subscriptions: UserSubscription[];

  @OneToMany(() => FavouriteStop, (favourite) => favourite.user)
  favouriteStops: FavouriteStop[];

  @OneToMany(() => FavouriteDockingStation, (favourite) => favourite.user)
  favouriteDockingStations: FavouriteDockingStation[];

  @OneToMany(() => FavouriteLocation, (favourite) => favourite.user)
  favouriteLocations: FavouriteLocation[];

  @OneToMany(() => FavouriteLine, (favourite) => favourite.user)
  favouriteLines: FavouriteLine[];

  @OneToMany(() => FavouriteRoute, (favourite) => favourite.user)
  favouriteRoutes: FavouriteRoute[];
}
