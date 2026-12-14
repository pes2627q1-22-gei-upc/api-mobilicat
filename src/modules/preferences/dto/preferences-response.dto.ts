import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { Language } from '../enums/language.enum';

export class PreferencesResponseDto {
  @Expose()
  @ApiProperty({ enum: Language, enumName: 'Language', example: Language.CA })
  language: Language;

  @Expose()
  @ApiProperty({ description: 'Vibrate when arriving at the destination' })
  vibrateOnArrival: boolean;

  @Expose()
  @ApiProperty({ description: 'Notify incidents on saved lines and routes' })
  notifyIncidents: boolean;

  @Expose()
  @ApiProperty({ description: 'Notify before the departure of a trip' })
  notifyDeparture: boolean;

  @Expose()
  @ApiProperty({
    type: 'integer',
    description: 'Minutes before departure to notify',
    example: 10,
  })
  departureNotice: number;

  @Expose()
  @ApiProperty({
    description:
      'Recommend the trips the user makes often. `false`: they are not saved',
  })
  recommendationsEnabled: boolean;

  @Expose()
  @ApiProperty({ description: 'm/s', example: 1.4 })
  walkingSpeed: number;

  @Expose()
  @ApiProperty({ description: 'm/s', example: 4.5 })
  bikingSpeed: number;
}
