import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HandlersModule } from '../handlers/handlers.module';
import { OtpModule } from '../otp/otp.module';
import { HandlersHealthIndicator } from './handlers.health';
import { HealthController } from './health.controller';
import { OtpHealthIndicator } from './otp.health';
import { PostgisHealthIndicator } from './postgis.health';

@Module({
  imports: [TerminusModule, HandlersModule, OtpModule],
  controllers: [HealthController],
  providers: [
    PostgisHealthIndicator,
    HandlersHealthIndicator,
    OtpHealthIndicator,
  ],
})
export class HealthModule {}
