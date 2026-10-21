import type { HandlerConfig } from './interfaces/handler-config.interface';

/**
 * Data integrations of the API: one entry per feed of TMB, AMB, Rodalies,
 * FGC and TRAM (GTFS, GTFS-RT or REST) and of Bicing and AMBici (GBFS).
 * Empty until the importers and the realtime clients exist.
 */
export const HANDLERS: readonly HandlerConfig[] = [];
