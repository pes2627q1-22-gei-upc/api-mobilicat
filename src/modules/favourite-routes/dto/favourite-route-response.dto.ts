import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { TimePreference } from '../../../database/enums';
import { Weekday } from '../enums/weekday.enum';
import { StretchResponseDto } from './stretch-response.dto';

export class PersonalizedRouteResponseDto {
  @Expose()
  @ApiProperty({ example: '08:00:00' })
  startTime: string;

  @Expose()
  @ApiProperty({ example: '08:27:00' })
  endTime: string;

  @Expose()
  @ApiProperty({ type: 'integer', description: 'Seconds' })
  medianOffset: number;

  @Expose()
  @Type(() => StretchResponseDto)
  @ApiProperty({ type: StretchResponseDto, isArray: true })
  stretches: StretchResponseDto[];
}

export class FavouriteRouteResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  favouriteRouteId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  personalizedRouteId: string;

  @Expose()
  @ApiProperty({ description: 'Name the user gave it' })
  name: string;

  @Expose()
  @ApiProperty({ enum: Weekday, enumName: 'Weekday', isArray: true })
  weekdays: Weekday[];

  @Expose()
  @ApiProperty({ example: '08:30' })
  targetTime: string;

  @Expose()
  @ApiProperty({ enum: TimePreference, enumName: 'TimePreference' })
  timePreference: TimePreference;

  @Expose()
  @Type(() => PersonalizedRouteResponseDto)
  @ApiProperty({ type: PersonalizedRouteResponseDto })
  route: PersonalizedRouteResponseDto;
}
