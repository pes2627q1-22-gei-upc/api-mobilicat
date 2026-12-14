import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { AllowedTransitMode } from '../../routes/enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../../routes/enums/routing-preference.enum';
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

  @Expose()
  @ApiProperty({
    enum: RoutingPreference,
    enumName: 'RoutingPreference',
    example: RoutingPreference.FASTEST,
    description: 'What matters most in a route, as in GET /routes',
  })
  routingPreference: RoutingPreference;

  @Expose()
  @ApiProperty({
    enum: AllowedTransitMode,
    enumName: 'AllowedTransitMode',
    isArray: true,
    example: Object.values(AllowedTransitMode),
    description:
      'Kinds of public transport the routes may use, as in GET /routes. ' +
      'Never empty; all of them by default',
  })
  transitModes: AllowedTransitMode[];

  @Expose()
  @ApiProperty({
    description: 'Only wheelchair accessible routes, as in GET /routes',
  })
  wheelchair: boolean;

  @Expose()
  @ApiProperty({
    description: 'Include routes with their own bike (`BIKE` in `modes`)',
  })
  useOwnBike: boolean;

  @Expose()
  @ApiProperty({
    description: 'Include shared bikes (`BIKE_SHARE` in `modes`)',
  })
  useBikeShare: boolean;
}
