import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { RoutesQueryDto } from '../dto/routes-query.dto';
import { BAD_REQUEST_EXAMPLES } from './routes-errors.example';

// Same options as the global pipe in setup-app.ts
const pipe = new ValidationPipe({ whitelist: true, transform: true });

async function bodyOf(query: Record<string, string>): Promise<unknown> {
  try {
    await pipe.transform(query, { type: 'query', metatype: RoutesQueryDto });
  } catch (error) {
    if (error instanceof BadRequestException) return error.getResponse();
    throw error;
  }
  throw new Error('the query passed validation');
}

describe('BAD_REQUEST_EXAMPLES', () => {
  it.each(Object.entries(BAD_REQUEST_EXAMPLES))(
    '%s is the real answer to its query',
    async (_key, example) => {
      expect(await bodyOf(example.query)).toEqual(example.value);
    },
  );
});
