import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString, Length } from 'class-validator';
import { TPlatform } from '../../../database/enums';

export class ConnectGoogleCalendarDto {
  @ApiProperty({
    description:
      'Authorization code (server auth code) that Google gives the app for ' +
      'the scope `https://www.googleapis.com/auth/calendar.events`. It ' +
      'works once',
  })
  @IsString()
  @Length(1, 2048)
  code: string;

  @ApiProperty({
    enum: TPlatform,
    enumName: 'Platform',
    description: 'Where the code was asked for',
  })
  @IsEnum(TPlatform)
  platform: TPlatform;
}
