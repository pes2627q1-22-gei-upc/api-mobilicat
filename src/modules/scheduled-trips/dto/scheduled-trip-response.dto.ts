import { ApiProperty } from '@nestjs/swagger';
import { TimePreference, TRecurrence } from '../../../database/enums';
import { Weekday } from '../../favourite-routes/enums/weekday.enum';

export class ScheduledTripPlaceResponseDto {
  @ApiProperty({ example: 'Plaça Catalunya' })
  name: string;

  @ApiProperty({ type: Number, nullable: true, example: 41.387 })
  lat: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 2.17 })
  lon: number | null;
}

export class ScheduledTripResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Feina' })
  name: string;

  @ApiProperty({ type: ScheduledTripPlaceResponseDto })
  origin: ScheduledTripPlaceResponseDto;

  @ApiProperty({ type: ScheduledTripPlaceResponseDto })
  destination: ScheduledTripPlaceResponseDto;

  @ApiProperty({ enum: TimePreference, enumName: 'TimePreference' })
  timeMode: TimePreference;

  @ApiProperty({ example: '09:00' })
  time: string;

  @ApiProperty({ format: 'date', example: '2026-12-14' })
  startDate: string;

  @ApiProperty({ enum: TRecurrence, enumName: 'Recurrence' })
  recurrence: TRecurrence;

  @ApiProperty({
    enum: Weekday,
    enumName: 'Weekday',
    isArray: true,
    description: 'Empty if it is `ONCE`',
  })
  weekdays: Weekday[];

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Null too once that saved route is deleted',
  })
  favouriteRouteId: string | null;

  @ApiProperty({ type: 'integer', nullable: true, example: 10 })
  alertMinutesBefore: number | null;

  @ApiProperty({ type: 'integer', nullable: true, example: 35 })
  durationMinutes: number | null;

  @ApiProperty({ description: 'Whether the user wants it in Google Calendar' })
  syncToGoogle: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Event in Google Calendar. Null with `syncToGoogle` means that it ' +
      'has not been copied yet',
  })
  googleEventId: string | null;
}
