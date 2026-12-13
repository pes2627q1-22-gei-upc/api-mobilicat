import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { TPlatform } from '../../../database/enums';

export class RegisterDeviceDto {
  @ApiProperty({ enum: TPlatform, enumName: 'TPlatform' })
  @IsEnum(TPlatform)
  platform: TPlatform;
}
