import { Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { Location } from './location.entity';

// No attributes of its own yet (team decision).
@Entity('parkings')
export class Parking {
  @PrimaryColumn('uuid')
  locationId: string;

  /** Saving a new Parking with a new `location` inserts both rows. */
  @OneToOne(() => Location, { onDelete: 'CASCADE', cascade: ['insert'] })
  @JoinColumn({ name: 'location_id' })
  location: Location;
}
