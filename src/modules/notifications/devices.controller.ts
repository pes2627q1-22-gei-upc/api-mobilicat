import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { DevicesService } from './devices.service';
import { DeviceParamsDto } from './dto/device-params.dto';
import { RegisterDeviceDto } from './dto/register-device.dto';

@ApiTags('notifications')
@Controller('me/devices/:token')
@Auth()
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Get push notifications on this device',
    description:
      'Call it after signing in and every time Firebase changes the token. ' +
      'If another account was using the device, it stops getting them there.',
  })
  @ApiNoContentResponse({ description: 'Registered' })
  @ApiBadRequestResponse({ description: 'Invalid platform or token' })
  register(
    @AuthUser('userId') userId: string,
    @Param() { token }: DeviceParamsDto,
    @Body() dto: RegisterDeviceDto,
  ): Promise<void> {
    return this.devicesService.register(userId, token, dto.platform);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Stop push notifications on this device',
    description:
      'Call it before signing out. Also a 204 if it was not registered.',
  })
  @ApiNoContentResponse({ description: 'Removed' })
  remove(
    @AuthUser('userId') userId: string,
    @Param() { token }: DeviceParamsDto,
  ): Promise<void> {
    return this.devicesService.remove(userId, token);
  }
}
