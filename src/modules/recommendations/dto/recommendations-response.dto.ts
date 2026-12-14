import { ApiProperty } from '@nestjs/swagger';
import { TFrequentPlace, TimePreference } from '../../../database/enums';
import { Weekday } from '../../favourite-routes/enums/weekday.enum';

export class RecommendationPlaceDto {
  @ApiProperty({ example: 'Casa', description: 'As the app sent it' })
  name: string;

  @ApiProperty({ example: 41.387 })
  lat: number;

  @ApiProperty({ example: 2.17 })
  lon: number;
}

export class RecommendationDestinationDto extends RecommendationPlaceDto {
  @ApiProperty({ enum: TFrequentPlace, enumName: 'FrequentPlaceType' })
  type: TFrequentPlace;
}

export class RecommendationPatternDto {
  @ApiProperty({
    enum: Weekday,
    enumName: 'Weekday',
    isArray: true,
    example: [Weekday.MONDAY, Weekday.WEDNESDAY],
  })
  weekdays: Weekday[];

  @ApiProperty({
    example: '08:30',
    description: 'Usual time, HH:MM, local time (Europe/Madrid)',
  })
  time: string;

  @ApiProperty({
    enum: TimePreference,
    enumName: 'TimePreference',
    description: 'Whether `time` is the arrival or the departure',
  })
  timeMode: TimePreference;

  @ApiProperty({
    type: 'integer',
    example: 12,
    description: 'Different days the trip was made in the last 8 weeks',
  })
  timesSeen: number;

  @ApiProperty({
    minimum: 0,
    maximum: 1,
    example: 0.85,
    description: 'How many of those `weekdays` the trip was made',
  })
  confidence: number;
}

export class RecommendationLineDto {
  @ApiProperty({ type: String, nullable: true, example: 'L3' })
  shortName: string | null;

  @ApiProperty({ type: String, nullable: true, example: '#1CA64D' })
  color: string | null;

  @ApiProperty({ type: String, nullable: true, example: '#FFFFFF' })
  textColor: string | null;
}

export class RecommendationSuggestionDto {
  @ApiProperty({
    format: 'date-time',
    example: '2026-12-14T07:20:00Z',
    description: 'When to leave the origin',
  })
  leaveAt: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2026-12-14T07:28:00Z',
    description: 'When the first vehicle leaves. Null without one, as the rest',
  })
  vehicleDeparture: string | null;

  @ApiProperty({ type: RecommendationLineDto, nullable: true })
  line: RecommendationLineDto | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Plaça Catalunya',
    description: 'Where to take the vehicle',
  })
  stopName: string | null;
}

export class RecommendationDto {
  @ApiProperty({
    example: 'rec_1f0c9e6b2a7d4853',
    description:
      'The same while the user keeps going to that destination in that part ' +
      'of the day, so the app can remember the dismissed ones',
  })
  id: string;

  @ApiProperty({ type: RecommendationPlaceDto })
  origin: RecommendationPlaceDto;

  @ApiProperty({ type: RecommendationDestinationDto })
  destination: RecommendationDestinationDto;

  @ApiProperty({ type: RecommendationPatternDto })
  pattern: RecommendationPatternDto;

  @ApiProperty({
    type: RecommendationSuggestionDto,
    nullable: true,
    description: 'What to take today. Null if there is no departure to propose',
  })
  suggestion: RecommendationSuggestionDto | null;
}

export class RecommendationsResponseDto {
  @ApiProperty({ type: RecommendationDto, isArray: true })
  recommendations: RecommendationDto[];
}
