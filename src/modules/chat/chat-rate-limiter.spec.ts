import { ConflictException, HttpException } from '@nestjs/common';
import { ChatRateLimiter } from './chat-rate-limiter';

const NOW = new Date('2026-12-08T08:00:00Z');
const MARTA = '6f1c2e3d-0000-4000-8000-000000000001';
const JORDI = '6f1c2e3d-0000-4000-8000-000000000002';
const V15 = 'a1b2c3d4-0000-4000-8000-000000000001';
const H12 = 'a1b2c3d4-0000-4000-8000-000000000002';

/** The error that consume() throws, or undefined. */
function refusal(run: () => void): unknown {
  try {
    run();
    return undefined;
  } catch (error) {
    return error;
  }
}

describe('ChatRateLimiter', () => {
  let limiter: ChatRateLimiter;
  let sent = 0;

  /** Marta sends a new text to the V15, `after` ms after the last one. */
  const send = (after = 0, userId = MARTA) => {
    jest.advanceTimersByTime(after);
    limiter.consume(userId, V15, `Mensaje ${++sent}`);
  };

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    limiter = new ChatRateLimiter();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('lets a user send 5 messages in a row', () => {
    for (let i = 0; i < 5; i++) send();
  });

  it('refuses the 6th message in 10 s, saying when to retry', () => {
    for (let i = 0; i < 5; i++) send(i === 0 ? 0 : 1000);

    const error = refusal(() => send());

    expect(error).toBeInstanceOf(HttpException);
    expect(error).toMatchObject({ errorCode: 'rate_limited' });
    // The first message, 4 s ago, leaves the window in 6 s
    expect((error as HttpException).getResponse()).toMatchObject({
      statusCode: 429,
      retryAfterMs: 6000,
    });
  });

  it('lets the user send again once the oldest message leaves the window', () => {
    for (let i = 0; i < 5; i++) send(i === 0 ? 0 : 1000);
    expect(refusal(() => send())).toBeDefined();

    expect(refusal(() => send(6000))).toBeUndefined();
  });

  it('refuses the 21st message in a minute', () => {
    // Every 2.5 s: never 5 in 10 s
    for (let i = 0; i < 20; i++) send(i === 0 ? 0 : 2500);

    const error = refusal(() => send(2500));

    expect((error as HttpException).getResponse()).toMatchObject({
      retryAfterMs: 10_000,
    });
  });

  it('counts each user apart', () => {
    for (let i = 0; i < 5; i++) send();

    expect(refusal(() => send(0, JORDI))).toBeUndefined();
  });

  describe('repeated messages', () => {
    beforeEach(() => {
      limiter.consume(MARTA, V15, 'El V15 va lleno');
      limiter.remember(MARTA, V15, 'El V15 va lleno');
    });

    it('refuses the same text in the same chat, whatever the case', () => {
      const error = refusal(() =>
        limiter.consume(MARTA, V15, 'el v15 va LLENO'),
      );

      expect(error).toBeInstanceOf(ConflictException);
      expect(error).toMatchObject({ errorCode: 'duplicate_message' });
    });

    it('lets the same text go to another chat, or come from another user', () => {
      expect(
        refusal(() => limiter.consume(MARTA, H12, 'El V15 va lleno')),
      ).toBeUndefined();
      expect(
        refusal(() => limiter.consume(JORDI, V15, 'El V15 va lleno')),
      ).toBeUndefined();
    });

    it('lets the same text go again after a minute', () => {
      jest.advanceTimersByTime(60_000);

      expect(
        refusal(() => limiter.consume(MARTA, V15, 'El V15 va lleno')),
      ).toBeUndefined();
    });
  });

  it('lets a message that was not saved be sent again', () => {
    limiter.consume(MARTA, V15, 'El V15 va lleno');

    expect(
      refusal(() => limiter.consume(MARTA, V15, 'El V15 va lleno')),
    ).toBeUndefined();
  });

  it('forgets idle users when it sweeps', () => {
    send();
    limiter.remember(MARTA, V15, 'Mensaje 1');
    jest.advanceTimersByTime(59_999);
    limiter.sweep();
    expect(limiter['sentAt'].size).toBe(1);
    expect(limiter['lastMessages'].size).toBe(1);

    jest.advanceTimersByTime(1);
    limiter.sweep();

    expect(limiter['sentAt'].size).toBe(0);
    expect(limiter['lastMessages'].size).toBe(0);
  });
});
