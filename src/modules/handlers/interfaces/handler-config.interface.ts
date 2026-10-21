import type { HandlerKind } from '../enums/handler-kind.enum';

/** Static configuration of a data integration ("handler"). */
export interface HandlerConfig {
  /** Stable id, e.g. `rodalies-gtfs-rt`. */
  handlerId: string;
  kind: HandlerKind;
  /** How often the handler refreshes its data. */
  refreshSeconds: number;
  /** Data older than this makes the handler (and /health/ready) not ready. */
  staleAfterSeconds: number;
}
