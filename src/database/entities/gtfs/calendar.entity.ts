import {
  Check,
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';
import { Service } from './service.entity';

@Entity('calendars')
@Check('chk_calendars_date_order', '"end_date" >= "start_date"')
export class Calendar {
  @PrimaryColumn('uuid')
  serviceId: string;

  @OneToOne(() => Service, (service) => service.calendar, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'service_id' })
  service: Service;

  @Column('boolean')
  monday: boolean;

  @Column('boolean')
  tuesday: boolean;

  @Column('boolean')
  wednesday: boolean;

  @Column('boolean')
  thursday: boolean;

  @Column('boolean')
  friday: boolean;

  @Column('boolean')
  saturday: boolean;

  @Column('boolean')
  sunday: boolean;

  @Column('date')
  startDate: string;

  @Column('date')
  endDate: string;
}
