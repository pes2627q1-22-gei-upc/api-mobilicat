import { Module } from '@nestjs/common';
import { OtpService } from './otp.service';

// Client of the OpenTripPlanner API.
@Module({
  providers: [OtpService],
  exports: [OtpService],
})
export class OtpModule {}
