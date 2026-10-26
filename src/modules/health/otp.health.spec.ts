import { Test } from '@nestjs/testing';
import { HealthIndicatorService } from '@nestjs/terminus';
import { OtpService } from '../otp/otp.service';
import { OtpHealthIndicator } from './otp.health';

describe('OtpHealthIndicator', () => {
  let indicator: OtpHealthIndicator;
  const checkHealth = jest.fn();

  beforeEach(async () => {
    checkHealth.mockReset();

    const moduleRef = await Test.createTestingModule({
      providers: [
        OtpHealthIndicator,
        HealthIndicatorService,
        { provide: OtpService, useValue: { checkHealth } },
      ],
    }).compile();

    indicator = moduleRef.get(OtpHealthIndicator);
  });

  it('is up when OTP is ready', async () => {
    checkHealth.mockResolvedValue(undefined);

    const result = await indicator.isHealthy('otp');

    expect(checkHealth).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(result).toMatchObject({ otp: { status: 'up' } });
  });

  it('is down with the reason when OTP is not ready', async () => {
    checkHealth.mockRejectedValue(
      new Error(
        'OTP is not ready (HTTP 404): Graph ready, waiting for updaters',
      ),
    );

    const result = await indicator.isHealthy('otp');

    expect(result).toMatchObject({
      otp: {
        status: 'down',
        message:
          'OTP is not ready (HTTP 404): Graph ready, waiting for updaters',
      },
    });
  });
});
