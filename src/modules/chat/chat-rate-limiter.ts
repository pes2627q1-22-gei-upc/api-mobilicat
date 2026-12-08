import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import {
  CHAT_DUPLICATE_WINDOW_MS,
  CHAT_RATE_LIMITS,
  type ChatRateLimit,
} from './chat.constants';
import { ChatErrorCode } from './enums/chat-error-code.enum';

/** The longest that any limit needs to remember a message. */
const MEMORY_MS = Math.max(
  CHAT_DUPLICATE_WINDOW_MS,
  ...CHAT_RATE_LIMITS.map(({ windowMs }) => windowMs),
);

/** The last message of a user in a chat. */
interface LastMessage {
  text: string;
  sentAt: number;
}

/** 429 rate_limited: the user can send again in `retryAfterMs`. */
export function rateLimitedException(retryAfterMs: number): HttpException {
  return new HttpException(
    {
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      message: 'Too many messages: wait a moment before sending another',
      retryAfterMs,
    },
    HttpStatus.TOO_MANY_REQUESTS,
    { errorCode: ChatErrorCode.RATE_LIMITED },
  );
}

/** How long until the user is under `limit` again: 0 if they are. */
function waitFor(
  sentAt: number[],
  { limit, windowMs }: ChatRateLimit,
  now: number,
): number {
  const inWindow = sentAt.filter((time) => now - time < windowMs);
  if (inWindow.length < limit) return 0;
  // Once enough of the oldest messages leave the window
  return inWindow[inWindow.length - limit] + windowMs - now;
}

const lastMessageKey = (userId: string, routeId: string) =>
  `${userId}:${routeId}`;

/** Repeats are spotted whatever the case. The text is already sanitized. */
const normalize = (content: string) => content.toLocaleLowerCase();

/**
 * Antispam of the chat, per user and in memory: enough with one instance of
 * the API. With more, the counts would have to go to Redis.
 */
@Injectable()
export class ChatRateLimiter {
  /** When each user sent their recent messages, the oldest first. */
  private readonly sentAt = new Map<string, number[]>();

  /** The last message of each user in each chat. */
  private readonly lastMessages = new Map<string, LastMessage>();

  /**
   * Counts a message that the user is about to send: 409 if it repeats their
   * last message in the chat, 429 if it goes over CHAT_RATE_LIMITS. A
   * refused message does not count.
   */
  consume(userId: string, routeId: string, content: string): void {
    const now = Date.now();

    const last = this.lastMessages.get(lastMessageKey(userId, routeId));
    if (
      last &&
      last.text === normalize(content) &&
      now - last.sentAt < CHAT_DUPLICATE_WINDOW_MS
    ) {
      throw new ConflictException(
        'You have just sent that message to this chat',
        { errorCode: ChatErrorCode.DUPLICATE_MESSAGE },
      );
    }

    const recent = (this.sentAt.get(userId) ?? []).filter(
      (time) => now - time < MEMORY_MS,
    );
    const retryAfterMs = Math.max(
      ...CHAT_RATE_LIMITS.map((limit) => waitFor(recent, limit, now)),
    );
    if (retryAfterMs > 0) {
      this.sentAt.set(userId, recent);
      throw rateLimitedException(retryAfterMs);
    }
    recent.push(now);
    this.sentAt.set(userId, recent);
  }

  /**
   * Remembers a message once saved, to spot it if it is sent again. Not in
   * consume(): a message that fails to save can be sent again.
   */
  remember(userId: string, routeId: string, content: string): void {
    this.lastMessages.set(lastMessageKey(userId, routeId), {
      text: normalize(content),
      sentAt: Date.now(),
    });
  }

  /** Forgets what no limit needs any more, so idle users take no memory. */
  @Interval('chat-rate-limiter-sweep', MEMORY_MS)
  sweep(): void {
    const now = Date.now();
    for (const [userId, times] of this.sentAt) {
      if (now - (times.at(-1) ?? 0) >= MEMORY_MS) {
        this.sentAt.delete(userId);
      }
    }
    for (const [key, { sentAt }] of this.lastMessages) {
      if (now - sentAt >= CHAT_DUPLICATE_WINDOW_MS) {
        this.lastMessages.delete(key);
      }
    }
  }
}
