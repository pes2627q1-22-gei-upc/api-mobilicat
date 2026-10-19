import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Agency } from './agency.entity';
import { CalendarDate } from './calendar-date.entity';
import { Calendar } from './calendar.entity';
import { Trip } from './trip.entity';

@Entity('services')
@Unique('uq_services_agency_id_source_id', ['agencyId', 'sourceId'])
export class Service {
  @PrimaryGeneratedColumn('uuid')
  serviceId: string;

  @Column('uuid')
  agencyId: string;

  @ManyToOne(() => Agency, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agency_id' })
  agency: Agency;

  @Column('text')
  sourceId: string;

  @OneToOne(() => Calendar, (calendar) => calendar.service)
  calendar: Calendar | null;

  @OneToMany(() => CalendarDate, (calendarDate) => calendarDate.service)
  calendarDates: CalendarDate[];

  @OneToMany(() => Trip, (trip) => trip.service)
  trips: Trip[];
}
