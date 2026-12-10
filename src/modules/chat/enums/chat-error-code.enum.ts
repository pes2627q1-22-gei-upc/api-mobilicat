/**
 * `errorCode` of the chat errors that the app tells apart. The others take
 * the name of their status (`unauthorized`, `forbidden`...).
 */
export enum ChatErrorCode {
  /** The payload or the query is not valid. */
  INVALID_PAYLOAD = 'invalid_payload',
  /** A message for a chat the socket has not joined. */
  NOT_IN_ROOM = 'not_in_room',
  /** The line does not exist. */
  CHAT_NOT_FOUND = 'chat_not_found',
  /** The same text as the user's last message in the chat, just sent. */
  DUPLICATE_MESSAGE = 'duplicate_message',
  /** Over CHAT_RATE_LIMITS: the error says when to retry (retryAfterMs). */
  RATE_LIMITED = 'rate_limited',
  /** The socket is already in CHAT_MAX_ROOMS_PER_SOCKET chats. */
  TOO_MANY_ROOMS = 'too_many_rooms',
  /** A bug: the details stay in the log. */
  INTERNAL_ERROR = 'internal_error',
}
