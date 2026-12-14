/**
 * The two TRAM networks. Each one is its own OTP feed (`feedId`), built from
 * its own GTFS (opendata.tram.cat/GTFS/zip/TBX.zip and TBS.zip), and its
 * realtime is asked to the TRAM API by `networkId`.
 */
export const TRAM_NETWORKS = [
  { feedId: 'tbx', networkId: 1, name: 'Trambaix' },
  { feedId: 'tbs', networkId: 2, name: 'Trambesòs' },
] as const;

export type TramNetwork = (typeof TRAM_NETWORKS)[number];
export type TramFeedId = TramNetwork['feedId'];

export const TRAM_FEED_IDS: readonly TramFeedId[] = TRAM_NETWORKS.map(
  (network) => network.feedId,
);

/** The kinds of GTFS-RT feed TRAM publishes for each network. */
export type TramFeedKind = 'trip-updates' | 'alerts';
