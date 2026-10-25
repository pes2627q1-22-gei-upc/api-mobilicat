import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TRoute } from '../../enums';
import { colorTransformer } from '../../transformers/color.transformer';
import { Agency } from './agency.entity';
import { Trip } from './trip.entity';

@Entity('routes')
@Unique('uq_routes_agency_id_source_id', ['agencyId', 'sourceId'])
@Check(
  'chk_routes_name',
  '"route_short_name" IS NOT NULL OR "route_long_name" IS NOT NULL',
)
@Check('chk_routes_route_color_range', '"route_color" BETWEEN 0 AND 4294967295')
@Check(
  'chk_routes_route_text_color_range',
  '"route_text_color" BETWEEN 0 AND 4294967295',
)
export class Route {
  @PrimaryGeneratedColumn('uuid')
  routeId: string;

  @Column('uuid')
  agencyId: string;

  @ManyToOne(() => Agency, (agency) => agency.routes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agency_id' })
  agency: Agency;

  @Column('text')
  sourceId: string;

  @Column('text', { nullable: true })
  routeShortName: string | null;

  @Column('text', { nullable: true })
  routeLongName: string | null;

  @Column({ type: 'enum', enum: TRoute, enumName: 't_route' })
  routeType: TRoute;

  /** 0xRRGGBBAA, white by default. */
  @Column('bigint', { transformer: colorTransformer, default: 0xffffffff })
  routeColor: number;

  /** 0xRRGGBBAA, black by default. */
  @Column('bigint', { transformer: colorTransformer, default: 0x000000ff })
  routeTextColor: number;

  @Column('text', { nullable: true })
  routeDesc: string | null;

  @OneToMany(() => Trip, (trip) => trip.route)
  trips: Trip[];
}
