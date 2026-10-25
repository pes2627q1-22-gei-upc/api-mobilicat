import {
  Column,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { DockingStation } from '../gbfs/docking-station.entity';
import { Route } from './route.entity';

@Entity('agencies')
@Index('uq_agencies_source_id', ['sourceId'], { unique: true })
export class Agency {
  @PrimaryGeneratedColumn('uuid')
  agencyId: string;

  /**
   * Agency id in OTP, `feedId:agency_id` (e.g. `2:2`): the GTFS agency_id
   * alone can repeat across feeds. The OTP sync upserts by it.
   */
  @Column('text', { nullable: true })
  sourceId: string | null;

  @Column('text', { nullable: true })
  otpFeedId: string | null;

  @Column('text')
  agencyName: string;

  @Column('text')
  agencyUrl: string;

  /** IANA time zone, e.g. `Europe/Madrid`. */
  @Column('text')
  agencyTimezone: string;

  @Column('text', { nullable: true })
  agencyPhone: string | null;

  @Column('text', { nullable: true })
  agencyFareUrl: string | null;

  @Column('text', { nullable: true })
  agencyEmail: string | null;

  @OneToMany(() => Route, (route) => route.agency)
  routes: Route[];

  @OneToMany(() => DockingStation, (station) => station.agency)
  dockingStations: DockingStation[];
}
