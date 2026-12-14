import { Logger } from '@nestjs/common';
import type { OtpService } from '../otp/otp.service';
import { call, L3, SERVICE_DAY } from './active-route.fixture';
import { ActiveRouteOtpService } from './active-route-otp.service';

const { trip, ...otpIds } = L3.otp!;
const unresolved = { ...L3, otp: otpIds };
const departure = (time: number, tripId: string) => ({
  serviceDay: SERVICE_DAY,
  scheduledDeparture: time,
  trip: { gtfsId: tripId },
});

describe('ActiveRouteOtpService', () => {
  const graphql = jest.fn();
  const service = new ActiveRouteOtpService({
    graphql,
  } as unknown as OtpService);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  it('finds the trip by line and planned departure', async () => {
    graphql.mockResolvedValue({
      r0: {
        stoptimesForPatterns: [
          {
            pattern: { route: { gtfsId: 'tmb:l1' } },
            stoptimes: [departure(8 * 3600, 'tmb:other-line')],
          },
          {
            pattern: { route: { gtfsId: 'tmb:l3' } },
            stoptimes: [
              departure(8 * 3600 - 180, 'tmb:previous'),
              departure(8 * 3600, 'tmb:trip'),
            ],
          },
        ],
      },
    });

    const withoutOtp = { ...L3, otp: null };
    expect(await service.resolveTrips([withoutOtp, unresolved, L3])).toEqual([
      withoutOtp,
      L3,
      L3,
    ]);
    expect(graphql).toHaveBeenCalledTimes(1);
    expect(graphql.mock.calls[0]).toEqual([
      expect.stringContaining('$id0: String!, $start0: Long!'),
      { id0: 'tmb:sants', start0: SERVICE_DAY + 8 * 3600 - 600 },
    ]);
  });

  it('does not look again for a trip that does not exist', async () => {
    graphql.mockResolvedValue({ r0: { stoptimesForPatterns: [] } });
    const [stretch] = await service.resolveTrips([unresolved]);
    expect(stretch.otp?.trip).toBeNull();

    await service.resolveTrips([stretch]);
    expect(graphql).toHaveBeenCalledTimes(1);
  });

  it('asks for each trip, line and stop once', async () => {
    const calls = [call('tmb:sants', 0)];
    const alert = { id: 'a' };
    graphql.mockResolvedValue({
      r0: { stoptimesForDate: calls },
      r1: { alerts: [alert, null] },
      r2: null,
      r3: { alerts: null },
    });

    const status = await service.getStatus([L3, L3]);

    expect(status?.calls).toEqual(
      new Map([[`tmb:trip|${SERVICE_DAY}`, calls]]),
    );
    expect(status?.alerts).toEqual(
      new Map([
        ['tmb:l3', [alert]],
        ['tmb:sants', []],
        ['tmb:diagonal', []],
      ]),
    );
    expect(graphql.mock.calls[0][1]).toEqual({
      id0: trip!.tripId,
      date0: '20261214',
      id1: 'tmb:l3',
      id2: 'tmb:sants',
      id3: 'tmb:diagonal',
    });
  });

  it('changes nothing when OTP does not answer', async () => {
    graphql.mockRejectedValue(new Error('down'));
    expect(await service.resolveTrips([unresolved])).toEqual([unresolved]);
    expect(await service.getStatus([L3])).toBeNull();
  });
});
