import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import type { Socket } from 'socket.io';
import { AccountBlockedException } from '../moderation/account-blocked.exception';
import type { RestrictionResponseDto } from '../moderation/dto/moderation-status-response.dto';
import { ChatErrorCode } from './enums/chat-error-code.enum';

/** What a chat event that fails answers. */
export interface ChatError {
  statusCode: number;
  errorCode: string;
  /** A list for the validation errors, as over HTTP. */
  message: string | string[];
  /** Only with rate_limited: when the user can send again. */
  retryAfterMs?: number;
  /** Only with account_blocked: why, and until when. */
  restriction?: RestrictionResponseDto;
}

/** How @nestjs/authentication refuses a ws message (in a WsException). */
interface AuthRefusal {
  statusCode: number;
  message: string;
  errorCode?: string;
}

function isAuthRefusal(error: unknown): error is AuthRefusal {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as AuthRefusal).statusCode === 'number' &&
    typeof (error as AuthRefusal).message === 'string'
  );
}

function errorCodeOf(statusCode: number, errorCode?: string): string {
  if (errorCode) return errorCode;
  // A payload that does not pass the ValidationPipe
  if (statusCode === HttpStatus.BAD_REQUEST) {
    return ChatErrorCode.INVALID_PAYLOAD;
  }
  return (HttpStatus[statusCode] ?? 'error').toLowerCase();
}

/** The ChatError of an exception thrown while handling a chat event. */
export function toChatError(exception: unknown): ChatError {
  if (exception instanceof HttpException) {
    const statusCode = exception.getStatus();
    const body = exception.getResponse();
    const { message = exception.message, retryAfterMs } =
      typeof body === 'string'
        ? { message: body }
        : (body as Pick<ChatError, 'message' | 'retryAfterMs'>);
    return {
      statusCode,
      errorCode: errorCodeOf(statusCode, exception.errorCode),
      message,
      ...(typeof retryAfterMs === 'number' && { retryAfterMs }),
      ...(exception instanceof AccountBlockedException && {
        restriction: exception.restriction,
      }),
    };
  }
  if (exception instanceof WsException) {
    const error = exception.getError();
    if (isAuthRefusal(error)) {
      return {
        statusCode: error.statusCode,
        errorCode: errorCodeOf(error.statusCode, error.errorCode),
        message: error.message,
      };
    }
  }
  return {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    errorCode: ChatErrorCode.INTERNAL_ERROR,
    message: 'Internal server error',
  };
}

/**
 * Answers a chat event that fails in its ack, `{ ok: false, error }`, so the
 * app knows which emit failed. Without it, Nest would answer an
 * HttpException (a 400 of the ValidationPipe, a 404) with "Internal server
 * error" in an `exception` event. An emit without ack still gets that event,
 * with the same error.
 */
@Catch()
export class ChatWsExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ChatWsExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const error = toChatError(exception);
    if (error.statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(exception);
    }

    // A ws handler gets [client, data, ack, pattern]: ack is the callback of
    // the emit, when the app passed one
    const ack = host.getArgByIndex<((response: unknown) => void) | undefined>(
      2,
    );
    if (typeof ack === 'function') {
      ack({ ok: false, error });
    } else {
      host.switchToWs().getClient<Socket>().emit('exception', error);
    }
  }
}
