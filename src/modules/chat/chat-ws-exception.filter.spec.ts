import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { rateLimitedException } from './chat-rate-limiter';
import { toChatError } from './chat-ws-exception.filter';

describe('toChatError', () => {
  it('keeps the errorCode of an HttpException', () => {
    const exception = new ForbiddenException('Join first', {
      errorCode: 'not_in_room',
    });

    expect(toChatError(exception)).toEqual({
      statusCode: 403,
      errorCode: 'not_in_room',
      message: 'Join first',
    });
  });

  it('gives invalid_payload and the list of messages to a validation error', () => {
    const exception = new BadRequestException(['routeId must be a UUID']);

    expect(toChatError(exception)).toEqual({
      statusCode: 400,
      errorCode: 'invalid_payload',
      message: ['routeId must be a UUID'],
    });
  });

  it('tells a rate-limited user when to retry', () => {
    expect(toChatError(rateLimitedException(6000))).toEqual({
      statusCode: 429,
      errorCode: 'rate_limited',
      message: 'Too many messages: wait a moment before sending another',
      retryAfterMs: 6000,
    });
  });

  it('names the other errors after their status', () => {
    const exception = new HttpException('Slow down', HttpStatus.CONFLICT);

    expect(toChatError(exception)).toEqual({
      statusCode: 409,
      errorCode: 'conflict',
      message: 'Slow down',
    });
  });

  it('reads how @nestjs/authentication refuses a message', () => {
    const exception = new WsException({
      status: 'error',
      statusCode: 401,
      message: 'Unauthorized',
      errorCode: 'missing_credentials',
    });

    expect(toChatError(exception)).toEqual({
      statusCode: 401,
      errorCode: 'missing_credentials',
      message: 'Unauthorized',
    });
  });

  it('hides the details of any other error', () => {
    expect(toChatError(new Error('connection refused'))).toEqual({
      statusCode: 500,
      errorCode: 'internal_error',
      message: 'Internal server error',
    });
  });
});
