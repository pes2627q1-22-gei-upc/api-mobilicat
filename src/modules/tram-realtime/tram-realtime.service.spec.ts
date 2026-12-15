import { Logger } from '@nestjs/common';
import { transit_realtime } from 'gtfs-realtime-bindings';
import type { TramApiService } from './tram-api.service';
import { TramRealtimeService } from './tram-realtime.service';

/** A TripUpdates feed with one trip, as TRAM sends it. */
function tramFeed(tripId: string): Uint8Array {
  return transit_realtime.FeedMessage.encode({
    header: {
      gtfsRealtimeVersion: '2.0',
      incrementality: transit_realtime.FeedHeader.Incrementality.FULL_DATASET,
      timestamp: 1797288311,
    },
    entity: [{ id: 'LT13', tripUpdate: { trip: { tripId } } }],
  }).finish();
}

describe('TramRealtimeService', () => {
  const fetchFeed = jest.fn();
  const api = {
    isConfigured: jest.fn(),
    fetchFeed,
  } as unknown as jest.Mocked<TramApiService>;
  let service: TramRealtimeService;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    service = new TramRealtimeService(api);
  });

  afterEach(() => {
    service.onModuleDestroy();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const tripIds = (feed: transit_realtime.FeedMessage) =>
    feed.entity.map((entity) => entity.tripUpdate?.trip.tripId);

  it('serves each network the bytes TRAM sent for it', async () => {
    const tbx = tramFeed('2555_0420');
    const tbs = tramFeed('1987_0291');
    fetchFeed.mockImplementation((_kind: string, networkId: number) =>
      Promise.resolve(networkId === 1 ? tbx : tbs),
    );

    await service.refresh('trip-updates');

    expect(fetchFeed).toHaveBeenCalledWith('trip-updates', 1);
    expect(fetchFeed).toHaveBeenCalledWith('trip-updates', 2);
    expect(service.getFeedBytes('tbx', 'trip-updates')).toBe(tbx);
    expect(service.getFeedBytes('tbs', 'trip-updates')).toBe(tbs);
    expect(tripIds(service.getFeed('tbs', 'trip-updates'))).toEqual([
      '1987_0291',
    ]);
  });

  it('keeps trip updates and alerts apart', async () => {
    fetchFeed.mockResolvedValue(tramFeed('2555_0420'));

    await service.refresh('trip-updates');

    expect(service.getFeed('tbx', 'alerts').entity).toEqual([]);
  });

  it('serves an empty feed before the first fetch', () => {
    const feed = transit_realtime.FeedMessage.decode(
      service.getFeedBytes('tbx', 'trip-updates'),
    );

    expect(feed.entity).toEqual([]);
    expect(feed.header.gtfsRealtimeVersion).toBe('2.0');
  });

  it('keeps the last feed when a fetch fails, until it is stale', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-14T10:00:00Z') });
    fetchFeed.mockResolvedValue(tramFeed('2555_0420'));
    await service.refresh('trip-updates');

    fetchFeed.mockRejectedValue(new Error('TRAM answered 503'));
    jest.setSystemTime(new Date('2026-12-14T10:01:00Z'));
    await service.refresh('trip-updates');
    expect(tripIds(service.getFeed('tbx', 'trip-updates'))).toEqual([
      '2555_0420',
    ]);

    jest.setSystemTime(new Date('2026-12-14T10:02:01Z'));
    expect(service.getFeed('tbx', 'trip-updates').entity).toEqual([]);
  });

  it('keeps alerts longer than trip updates', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-14T10:00:00Z') });
    fetchFeed.mockResolvedValue(tramFeed('2555_0420'));
    await service.refresh('alerts');

    jest.setSystemTime(new Date('2026-12-14T10:09:00Z'));
    expect(service.getFeed('tbx', 'alerts').entity).toHaveLength(1);
  });

  it('rejects what is not a GTFS-RT feed and keeps the last one', async () => {
    fetchFeed.mockResolvedValueOnce(tramFeed('2555_0420'));
    fetchFeed.mockResolvedValueOnce(tramFeed('1987_0291'));
    await service.refresh('trip-updates');

    fetchFeed.mockResolvedValue(new TextEncoder().encode('<html>oops'));
    await service.refresh('trip-updates');

    expect(tripIds(service.getFeed('tbx', 'trip-updates'))).toEqual([
      '2555_0420',
    ]);
  });

  it('ignores a slow response that arrives after a later refresh', async () => {
    let finishEarlierTbs!: (bytes: Uint8Array) => void;
    const earlierTbs = new Promise<Uint8Array>((resolve) => {
      finishEarlierTbs = resolve;
    });
    fetchFeed.mockImplementation((_kind: string, networkId: number) =>
      Promise.resolve(tramFeed(networkId === 1 ? 'tbx-new' : 'tbs-new')),
    );
    // The first poll's Trambesòs request hangs; Trambaix answers at once
    fetchFeed.mockImplementationOnce(() =>
      Promise.resolve(tramFeed('tbx-old')),
    );
    fetchFeed.mockImplementationOnce(() => earlierTbs);

    const earlier = service.refresh('trip-updates');
    await Promise.resolve();
    await service.refresh('trip-updates');
    finishEarlierTbs(tramFeed('tbs-old'));
    await earlier;

    expect(tripIds(service.getFeed('tbs', 'trip-updates'))).toEqual([
      'tbs-new',
    ]);
    expect(tripIds(service.getFeed('tbx', 'trip-updates'))).toEqual([
      'tbx-new',
    ]);
  });

  it('stays off without credentials', () => {
    api.isConfigured.mockReturnValue(false);

    service.onModuleInit();

    expect(fetchFeed).not.toHaveBeenCalled();
  });
});
