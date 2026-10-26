import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { OtpService } from '../otp/otp.service';

const OTP_CHECK_TIMEOUT_MS = 3000;

/**
 * Reports `up` only if OpenTripPlanner answers 200 on its actuator health
 * endpoint, i.e. the graph is loaded and the real-time updaters are primed.
 */
@Injectable()
export class OtpHealthIndicator {
  constructor(
    private readonly otp: OtpService,
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {}

  isHealthy<const Key extends string>(key: Key) {
    return this.healthIndicatorService
      .check(key)
      .attempt(({ signal }) => this.otp.checkHealth(signal))
      .withTimeout(OTP_CHECK_TIMEOUT_MS);
  }
}
