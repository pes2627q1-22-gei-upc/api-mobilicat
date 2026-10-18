import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { TException } from '../../enums';
import { Service } from './service.entity';

@Entity('calendar_dates')
export class CalendarDate {
  @PrimaryColumn('uuid')
  serviceId: string;

  @PrimaryColumn('date')
  date: string;

  @ManyToOne(() => Service, (service) => service.calendarDates, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'service_id' })
  service: Service;

  @Column({ type: 'enum', enum: TException, enumName: 't_exception' })
  exceptionType: TException;
}
