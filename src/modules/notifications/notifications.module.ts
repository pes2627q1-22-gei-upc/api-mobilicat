import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeviceToken } from '../../database/entities/user/device-token.entity';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { firebaseMessagingProvider } from './firebase-messaging.provider';
import { PushService } from './push.service';

// The modules that send push notifications import this one
@Module({
  imports: [TypeOrmModule.forFeature([DeviceToken])],
  controllers: [DevicesController],
  providers: [DevicesService, PushService, firebaseMessagingProvider],
  exports: [PushService],
})
export class NotificationsModule {}
