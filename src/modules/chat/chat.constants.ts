/** Longest message (after SanitizeText), as an incident description. */
export const CHAT_MESSAGE_MAX_LENGTH = 500;

/** Messages in a page of the history when the app does not say. */
export const CHAT_PAGE_DEFAULT_LIMIT = 30;

/** Most messages in a page of the history. */
export const CHAT_PAGE_MAX_LIMIT = 100;

/** At most `limit` messages per user in any `windowMs`. */
export interface ChatRateLimit {
  limit: number;
  windowMs: number;
}

/** A burst of messages, and the pace kept over a minute. */
export const CHAT_RATE_LIMITS: readonly ChatRateLimit[] = [
  { limit: 5, windowMs: 10_000 },
  { limit: 20, windowMs: 60_000 },
];

/** How long the same text cannot be sent again to the same chat. */
export const CHAT_DUPLICATE_WINDOW_MS = 60_000;

/** Most chats a socket can be in at once. */
export const CHAT_MAX_ROOMS_PER_SOCKET = 5;

/**
 * Largest packet a socket can send (1 MB by default). A message is 500
 * characters, at most 4 bytes each, plus its routeId.
 */
export const CHAT_MAX_PAYLOAD_BYTES = 16_384;
