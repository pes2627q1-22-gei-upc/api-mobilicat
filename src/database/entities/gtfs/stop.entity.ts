import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { Location } from '../location/location.entity';
import { Agency } from './agency.entity';

@Entity('stops')
@Unique('uq_stops_agency_id_source_id', ['agencyId', 'sourceId'])
export class Stop {
  @PrimaryColumn('uuid')
  locationId: string;

  /** Saving a new Stop with a new `location` inserts both rows. */
  @OneToOne(() => Location, { onDelete: 'CASCADE', cascade: ['insert'] })
  @JoinColumn({ name: 'location_id' })
  location: Location;

  @Column('uuid')
  agencyId: string;

  @ManyToOne(() => Agency, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agency_id' })
  agency: Agency;

  /** Original id in the GTFS feed. */
  @Column('text')
  sourceId: string;

  @Column('text', { nullable: true })
  stopCode: string | null;

  @Column('text', { nullable: true })
  stopName: string | null;

  @Column('text', { nullable: true })
  stopDesc: string | null;

  @Column('boolean', { nullable: true })
  isWheelchairBoarding: boolean | null;
}
