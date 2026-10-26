import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Route } from './route.entity';
import { Stop } from './stop.entity';

// The lines that call at each stop. Without stop_times the model has no
// stop → route relation, so the OTP sync copies it here.
@Entity('stop_routes')
@Index('idx_stop_routes_route_id', ['routeId'])
export class StopRoute {
  @PrimaryColumn('uuid')
  stopId: string;

  @ManyToOne(() => Stop, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stop_id', referencedColumnName: 'locationId' })
  stop: Stop;

  @PrimaryColumn('uuid')
  routeId: string;

  @ManyToOne(() => Route, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'route_id' })
  route: Route;
}
