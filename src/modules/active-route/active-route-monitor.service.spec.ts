import { Logger } from '@nestjs/common';
import { LessThanOrEqual, type Repository } from 'typeorm';
import type { ActiveRoute } from '../../database/entities/user/active-route.entity';
import { at, L3 } from './active-route.fixture';
import type { PushService } from '../notifications/push.service';
import { Language } from '../preferences/enums/language.enum';
import { ActiveRouteMonitor } from './active-route-monitor.service';
import type { AffectationDetector } from './affectation-detector.service';
import { AffectationType } from './enums/affectation-type.enum';
import type { RouteAffectation } from './interfaces/active-route.interface';

describe('ActiveRouteMonitor', () => {
  const repo = { delete: jest.fn(), find: jest.fn(), update: jest.fn() };
  const detect = jest.fn();
  const send = jest.fn<Promise<void>, Parameters<PushService['send']>>();
  const monitor = new ActiveRouteMonitor(
    repo as unknown as Repository<ActiveRoute>,
    { detect } as unknown as AffectationDetector,
    { send } as unknown as PushService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: at(8) });
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    repo.find.mockResolvedValue([]);
    repo.update.mockResolvedValue({ affected: 1 });
  });

  afterEach(() => jest.useRealTimers());

  const delay = (delaySeconds: number): RouteAffectation => ({
    id: 'delay:1',
    type: AffectationType.DELAY,
    sequence: 1,
    lineName: 'L3',
    delaySeconds,
    incidentType: null,
    isConfirmed: true,
    description: null,
  });
  const route = (
    affectations: RouteAffectation[],
    notifiedKeys: string[] = [],
  ) => ({
    activeRouteId: 'r1',
    userId: 'marta',
    destinationName: 'Diagonal',
    stretches: [L3],
    affectations,
    notifiedKeys,
  });

  /** Runs a check with one route; returns the keys it saves. */
  async function checkWith(
    affectations: RouteAffectation[],
    notifiedKeys: string[] = [],
  ): Promise<string[]> {
    repo.find.mockResolvedValue([{}]);
    detect.mockResolvedValue([route(affectations, notifiedKeys)]);
    await monitor.check();
    const [, saved] = repo.update.mock.lastCall as [
      unknown,
      { notifiedKeys: string[] },
    ];
    return saved.notifiedKeys;
  }

  it('forgets the routes that ended an hour ago', async () => {
    await monitor.check();
    expect(repo.delete).toHaveBeenCalledWith({
      endsAt: LessThanOrEqual(at(7)),
    });
    expect(detect).not.toHaveBeenCalled();
  });

  it('saves what affects each route', async () => {
    await checkWith([]);
    expect(repo.update).toHaveBeenCalledWith(
      { activeRouteId: 'r1' },
      { stretches: [L3], affectations: [], notifiedKeys: [] },
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('notifies what is new, once', async () => {
    const keys = await checkWith([delay(400)]);
    expect(keys).toEqual(['delay:1:0']);
    expect(send).toHaveBeenCalledTimes(1);
    const [users, messageIn, data, android] = send.mock.calls[0];
    expect(users).toEqual(['marta']);
    expect(messageIn(Language.CA)).toEqual({
      title: 'Avís a la teva ruta cap a Diagonal',
      body: 'L3: 7 min de retard.',
    });
    expect(data).toEqual({
      type: 'ACTIVE_ROUTE_AFFECTED',
      activeRouteId: 'r1',
    });
    expect(android).toMatchObject({
      notification: { channelId: 'active_route' },
    });

    await checkWith([delay(600)], keys);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('notifies a delay again only when it gets much longer', async () => {
    const keys = await checkWith([delay(1900)], ['delay:1:0']);
    expect(keys).toEqual(['delay:1:0', 'delay:1:900', 'delay:1:1800']);
    await checkWith([delay(1000)], keys);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('does not notify a route finished meanwhile', async () => {
    repo.update.mockResolvedValue({ affected: 0 });
    await checkWith([delay(400)]);
    expect(send).not.toHaveBeenCalled();
  });

  it('checks the other routes when a notification fails', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    send.mockRejectedValueOnce(new Error('firebase'));
    repo.find.mockResolvedValue([{}]);
    detect.mockResolvedValue([route([delay(400)]), route([delay(400)])]);
    await monitor.check();
    expect(send).toHaveBeenCalledTimes(2);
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
