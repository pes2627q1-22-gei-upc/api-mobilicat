import { ApiProperty } from '@nestjs/swagger';
import { MaxLength } from 'class-validator';

export class DeviceParamsDto {
  // Firebase does not say how long a token can be; today's are under 200
  @ApiProperty({ description: 'FCM registration token', maxLength: 1024 })
  @MaxLength(1024)
  token: string;
}
