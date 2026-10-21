/** Runtime state of a handler, kept in memory by HandlersService. */
export interface HandlerStatus {
  /** Agencies whose data the handler loaded in its last successful run. */
  agencyIds: string[];
  alive: boolean;
  lastSuccessAt: Date | null;
  lastError: string | null;
  consecutiveFailures: number;
  /** Items loaded in the last run, e.g. `{ vehicles: 120 }`. */
  counts: Record<string, number>;
}
