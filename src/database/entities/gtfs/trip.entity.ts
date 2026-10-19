import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Agency } from './agency.entity';
import { Route } from './route.entity';
import { Service } from './service.entity';
import { Shape } from './shape.entity';
import { StopTime } from './stop-time.entity';

@Entity('trips')
@Unique('uq_trips_agency_id_source_id', ['agencyId', 'sourceId'])
@Index('idx_trips_route_id', ['routeId'])
@Index('idx_trips_service_id', ['serviceId'])
export class Trip {
  @PrimaryGeneratedColumn('uuid')
  tripId: string;

  @Column('uuid')
  agencyId: string;

  @ManyToOne(() => Agency, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agency_id' })
  agency: Agency;

  @Column('text')
  sourceId: string;

  @Column('uuid')
  routeId: string;

  @ManyToOne(() => Route, (route) => route.trips, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'route_id' })
  route: Route;

  @Column('uuid')
  serviceId: string;

  @ManyToOne(() => Service, (service) => service.trips, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'service_id' })
  service: Service;

  @Column('uuid', { nullable: true })
  shapeId: string | null;

  @ManyToOne(() => Shape, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'shape_id' })
  shape: Shape | null;

  @Column('text', { nullable: true })
  tripHeadsign: string | null;

  @Column('text', { nullable: true })
  tripShortName: string | null;

  @Column('boolean', { nullable: true })
  directionId: boolean | null;

  @Column('boolean', { nullable: true })
  isWheelchairAccessible: boolean | null;

  @Column('boolean', { nullable: true })
  bikesAllowed: boolean | null;

  @Column('real', { nullable: true })
  safeDurationFactor: number | null;

  @Column('real', { nullable: true })
  safeDurationOffset: number | null;

  @OneToMany(() => StopTime, (stopTime) => stopTime.trip)
  stopTimes: StopTime[];
}
