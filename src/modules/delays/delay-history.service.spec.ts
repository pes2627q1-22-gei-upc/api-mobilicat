import { DelayHistoryService } from './delay-history.service';

describe('DelayHistoryService', () => {
  const query = jest.fn();
  const service = new DelayHistoryService({ query } as never);

  beforeEach(() => query.mockReset());

  it('groups by line, stop, day and time band, oldest first', async () => {
    const at = (time: string) => new Date(`2026-12-14T${time}:00+01:00`);
    const call = { routeId: 'l3', stopId: 's1' };
    await service.append([
      { ...call, scheduledAt: at('09:10'), delaySeconds: 90 },
      { ...call, scheduledAt: at('08:10'), delaySeconds: -20 },
      { ...call, scheduledAt: at('10:00'), delaySeconds: 30 },
      { ...call, stopId: 's2', scheduledAt: at('08:10'), delaySeconds: 10 },
    ]);

    const [, [json, limit]] = query.mock.calls[0] as [string, [string, number]];
    expect(limit).toBe(30);
    expect(JSON.parse(json)).toEqual([
      { ...call, weekday: 1, timeBand: 4, delays: [-20, 90] },
      { routeId: 'l3', stopId: 's2', weekday: 1, timeBand: 4, delays: [10] },
      { ...call, weekday: 1, timeBand: 5, delays: [30] },
    ]);
  });

  it('does not query when nothing left', async () => {
    await service.append([]);
    expect(query).not.toHaveBeenCalled();
  });
});
