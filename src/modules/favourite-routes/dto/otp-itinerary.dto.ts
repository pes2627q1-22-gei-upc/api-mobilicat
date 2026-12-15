import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsInServiceArea } from '../../../common/validation/service-area';
import { OTP_MODES, type OtpMode } from '../enums/otp-mode.enum';

export const OTP_ID = /^[^:\s]+:\S+$/;
const OTP_ID_MAX_LENGTH = 200;
const OTP_ID_MESSAGE = '$property must be an OpenTripPlanner id (feedId:id)';
export const MAX_LEGS = 20;

export class OtpStopRefDto {
  @ApiProperty({ example: 'fgc:PC' })
  @MaxLength(OTP_ID_MAX_LENGTH)
  @Matches(OTP_ID, { message: OTP_ID_MESSAGE })
  gtfsId: string;
}

export class OtpRentalStationRefDto {
  @ApiProperty({ example: 'bicing:123' })
  @MaxLength(OTP_ID_MAX_LENGTH)
  @Matches(OTP_ID, { message: OTP_ID_MESSAGE })
  stationId: string;
}

export class OtpTripRefDto {
  @ApiProperty({ example: 'fgc:S1-0815' })
  @MaxLength(OTP_ID_MAX_LENGTH)
  @Matches(OTP_ID, { message: OTP_ID_MESSAGE })
  gtfsId: string;
}

export class OtpPlaceDto {
  @ApiProperty({ minimum: -90, maximum: 90, example: 41.3866 })
  @IsLatitude()
  @IsInServiceArea('lon')
  lat: number;

  @ApiProperty({ minimum: -180, maximum: 180, example: 2.1689 })
  @IsLongitude()
  lon: number;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'Our id of the stop (`stopId` of `/routes`). Preferred to `stop`',
  })
  @IsOptional()
  @IsUUID()
  stopId?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'Our id of the docking station (`stationId` of `/routes`). Preferred ' +
      'to `vehicleRentalStation`',
  })
  @IsOptional()
  @IsUUID()
  stationId?: string;

  @ApiPropertyOptional({
    type: OtpStopRefDto,
    description: 'Set when the place is a public transport stop',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => OtpStopRefDto)
  stop?: OtpStopRefDto;

  @ApiPropertyOptional({
    type: OtpRentalStationRefDto,
    description: 'Set when the place is a bike sharing station',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => OtpRentalStationRefDto)
  vehicleRentalStation?: OtpRentalStationRefDto;
}

export class OtpLegDto {
  @ApiProperty({ enum: Object.keys(OTP_MODES), example: 'RAIL' })
  @IsIn(Object.keys(OTP_MODES))
  mode: OtpMode;

  @ApiProperty({
    type: 'integer',
    description: 'Epoch milliseconds, as OTP returns it',
    example: 1795590300000,
  })
  @IsInt()
  @Min(0)
  startTime: number;

  @ApiProperty({
    type: 'integer',
    description: 'Epoch milliseconds, as OTP returns it',
    example: 1795591200000,
  })
  @IsInt()
  @Min(0)
  endTime: number;

  @ApiProperty({ type: OtpPlaceDto })
  @IsObject()
  @ValidateNested()
  @Type(() => OtpPlaceDto)
  from: OtpPlaceDto;

  @ApiProperty({ type: OtpPlaceDto })
  @IsObject()
  @ValidateNested()
  @Type(() => OtpPlaceDto)
  to: OtpPlaceDto;

  @ApiPropertyOptional({
    type: OtpTripRefDto,
    description:
      'Trip of a public transport leg. Not needed: a saved route keeps the ' +
      'line and the stops of each leg, not the trip of that day',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => OtpTripRefDto)
  trip?: OtpTripRefDto;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description: 'Our id of the line of a public transport leg (`routeId`)',
  })
  @IsOptional()
  @IsUUID()
  routeId?: string;
}

export class OtpItineraryDto {
  @ApiProperty({ type: [OtpLegDto], minItems: 1, maxItems: MAX_LEGS })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LEGS)
  @ValidateNested({ each: true })
  @Type(() => OtpLegDto)
  legs: OtpLegDto[];
}
