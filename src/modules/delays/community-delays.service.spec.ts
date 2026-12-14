import { CommunityDelaysService } from './community-delays.service';

const NOW = new Date('2026-12-14T08:30:00Z');
const at = (time: string) => new Date(`2026-12-14T${time}Z`);
const ids = { routeId: 'r1', stopId: 's1' };

describe('CommunityDelaysService', () => {
  const query = jest.fn();
  const manager = { query };
  const transaction = jest.fn((run: (m: object) => Promise<unknown>) =>
    run(manager),
  );
  const append = jest.fn();
  let enabled: boolean;
  const service = new CommunityDelaysService(
    {
      get: (key: string) => (key === 'DELAY_HISTORY_ENABLED' ? enabled : 2),
    } as never,
    { manager: { transaction } } as never,
    { append } as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    enabled = true;
    query.mockResolvedValue([]);
    append.mockResolvedValue(undefined);
  });

  it('adds the delay of the departure, in the same transaction', async () => {
    query.mockResolvedValue([
      // Leaves as soon as it arrives
      {
        ...ids,
        scheduledAt: at('08:00:00'),
        scheduledDepartureAt: at('08:00:00'),
        observedAt: at('08:04:10'),
      },
      // Late, but it still leaves on time: it waits 5 minutes at the stop
      {
        ...ids,
        scheduledAt: at('08:10:00'),
        scheduledDepartureAt: at('08:15:00'),
        observedAt: at('08:13:00'),
      },
      // Early
      {
        ...ids,
        scheduledAt: at('08:20:00'),
        scheduledDepartureAt: at('08:20:00'),
        observedAt: at('08:19:00'),
      },
    ]);

    await expect(service.addSettled(NOW)).resolves.toBe(3);
    // Reports of the last 5 minutes wait, and two are needed
    expect(query).toHaveBeenCalledWith(expect.any(String), [at('08:25:00'), 2]);
    expect(append).toHaveBeenCalledWith(
      [
        { ...ids, scheduledAt: at('08:00:00'), delaySeconds: 250 },
        { ...ids, scheduledAt: at('08:15:00'), delaySeconds: 0 },
        { ...ids, scheduledAt: at('08:20:00'), delaySeconds: -60 },
      ],
      manager,
    );
  });

  it('leaves out delays of more than an hour', async () => {
    query.mockResolvedValue([
      {
        ...ids,
        scheduledAt: at('07:00:00'),
        scheduledDepartureAt: at('07:00:00'),
        observedAt: at('08:00:01'),
      },
    ]);
    await expect(service.addSettled(NOW)).resolves.toBe(0);
    expect(append).toHaveBeenCalledWith([], manager);
  });

  it('does nothing when the history is off', async () => {
    enabled = false;
    await service.collect();
    expect(transaction).not.toHaveBeenCalled();
  });

  it('survives an error: the next run tries again', async () => {
    append.mockRejectedValue(new Error('down'));
    await expect(service.collect()).resolves.toBeUndefined();
  });
});
