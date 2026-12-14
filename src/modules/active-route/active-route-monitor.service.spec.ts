import { Logger } from '@nestjs/common';
import { LessThanOrEqual, type Repository } from 'typeorm';
import type { ActiveRoute } from '../../database/entities/user/active-route.entity';
import { at, L3 } from './active-route.fixture';
import { ActiveRouteMonitor } from './active-route-monitor.service';
import type { AffectationDetector } from './affectation-detector.service';

describe('ActiveRouteMonitor', () => {
  const repo = { delete: jest.fn(), find: jest.fn(), update: jest.fn() };
  const detect = jest.fn();
  const monitor = new ActiveRouteMonitor(
    repo as unknown as Repository<ActiveRoute>,
    { detect } as unknown as AffectationDetector,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: at(8) });
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    repo.find.mockResolvedValue([]);
  });

  afterEach(() => jest.useRealTimers());

  it('forgets the routes that ended an hour ago', async () => {
    await monitor.check();
    expect(repo.delete).toHaveBeenCalledWith({
      endsAt: LessThanOrEqual(at(7)),
    });
    expect(detect).not.toHaveBeenCalled();
  });

  it('saves what affects each route', async () => {
    const found = { activeRouteId: 'r1', stretches: [L3], affectations: [] };
    repo.find.mockResolvedValue([{}]);
    detect.mockResolvedValue([found]);
    await monitor.check();
    expect(repo.update).toHaveBeenCalledWith(
      { activeRouteId: 'r1' },
      expect.objectContaining({ stretches: [L3], affectations: [] }),
    );
  });

  it('does not overlap, and goes on after a failure', async () => {
    let fail!: (error: Error) => void;
    repo.find.mockReturnValueOnce(
      new Promise((_, reject) => {
        fail = reject;
      }),
    );
    const slow = monitor.check();
    await monitor.check();
    expect(repo.delete).toHaveBeenCalledTimes(1);

    fail(new Error('down'));
    await slow;
    await monitor.check();
    expect(repo.delete).toHaveBeenCalledTimes(2);
  });
});
