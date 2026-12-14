import {
  Check,
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';
import { AllowedTransitMode } from '../../../modules/routes/enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../../../modules/routes/enums/routing-preference.enum';
import { User } from './user.entity';

@Entity('user_settings')
@Check('chk_user_settings_departure_notice_nonneg', '"departure_notice" >= 0')
@Check(
  'chk_user_settings_transit_modes_not_empty',
  'cardinality("transit_modes") > 0',
)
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

  // Route preferences: what the app sends to GET /routes by default.
  @Column({
    type: 'enum',
    enum: RoutingPreference,
    enumName: 't_routing_preference',
    default: RoutingPreference.FASTEST,
  })
  routingPreference: RoutingPreference;

  /** Never empty. All of them: no kind is left out. */
  @Column({
    type: 'enum',
    enum: AllowedTransitMode,
    enumName: 't_allowed_transit_mode',
    array: true,
    default: Object.values(AllowedTransitMode),
  })
  transitModes: AllowedTransitMode[];

  @Column('boolean', { default: false })
  wheelchair: boolean;

  /** Adds `BIKE` to `modes`. */
  @Column('boolean', { default: false })
  useOwnBike: boolean;

  /** Adds `BIKE_SHARE` to `modes`. */
  @Column('boolean', { default: false })
  useBikeShare: boolean;
}
