import { validateQuery } from '../../../common/validation/validate-query.testing';
import { CHAT_MESSAGE_MAX_LENGTH } from '../chat.constants';
import { ListMessagesQueryDto } from './list-messages-query.dto';
import { SendMessageDto } from './send-message.dto';

// validateQuery runs the global ValidationPipe; a JSON body or a socket
// payload goes through the same pipe
const validate = <T>(dto: new () => T, body: Record<string, unknown>) =>
  validateQuery(dto, body as Record<string, string>);

const LINE = 'a1b2c3d4-0000-4000-8000-000000000001';
const MESSAGE = 'd4e5f6a7-0000-4000-8000-000000000004';

describe('ListMessagesQueryDto', () => {
  it('defaults to the latest 30 messages of the line', async () => {
    const { value, errors } = await validate(ListMessagesQueryDto, {
      routeId: LINE,
    });

    expect(errors).toBeUndefined();
    expect(value).toEqual({ routeId: LINE, limit: 30 });
  });

  it('lowercases the ids and reads the limit as a number', async () => {
    const { value, errors } = await validate(ListMessagesQueryDto, {
      routeId: LINE.toUpperCase(),
      before: MESSAGE.toUpperCase(),
      limit: '100',
    });

    expect(errors).toBeUndefined();
    expect(value).toEqual({ routeId: LINE, before: MESSAGE, limit: 100 });
  });

  it.each([
    ['no routeId', {}],
    ['a routeId that is not a UUID', { routeId: '42' }],
    ['a before that is not a UUID', { routeId: LINE, before: 'abc' }],
    ['a limit of 0', { routeId: LINE, limit: '0' }],
    ['a limit over 100', { routeId: LINE, limit: '101' }],
    ['a limit that is not an integer', { routeId: LINE, limit: '2.5' }],
  ])('rejects %s', async (_, query) => {
    const { errors } = await validate(ListMessagesQueryDto, query);

    expect(errors).toBeDefined();
  });
});

describe('SendMessageDto', () => {
  it('sanitizes the content', async () => {
    const { value, errors } = await validate(SendMessageDto, {
      routeId: LINE,
      content: '  El 33\tva\n\n lleno ',
    });

    expect(errors).toBeUndefined();
    expect(value).toEqual({ routeId: LINE, content: 'El 33 va lleno' });
  });

  it(`accepts ${CHAT_MESSAGE_MAX_LENGTH} characters`, async () => {
    const { errors } = await validate(SendMessageDto, {
      routeId: LINE,
      content: 'a'.repeat(CHAT_MESSAGE_MAX_LENGTH),
    });

    expect(errors).toBeUndefined();
  });

  it.each([
    ['an empty content once sanitized', { routeId: LINE, content: ' \n\t ' }],
    [
      'a content that is too long',
      { routeId: LINE, content: 'a'.repeat(CHAT_MESSAGE_MAX_LENGTH + 1) },
    ],
    ['a content that is not a string', { routeId: LINE, content: 33 }],
    ['no routeId', { content: 'El 33 va lleno' }],
  ])('rejects %s', async (_, body) => {
    const { errors } = await validate(SendMessageDto, body);

    expect(errors).toBeDefined();
  });
});
