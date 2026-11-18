import { BadRequestException, type Type, ValidationPipe } from '@nestjs/common';

// The same options as the global pipe in setup-app.ts
const pipe = new ValidationPipe({ whitelist: true, transform: true });

/**
 * Runs a raw query string object (values as strings, like Express gives them)
 * through the global ValidationPipe. Resolves to the DTO, or to the 400
 * messages if it is rejected. For DTO tests only.
 */
export async function validateQuery<T>(
  dto: Type<T>,
  query: Record<string, string>,
): Promise<{ value?: T; errors?: string[] }> {
  try {
    const value = (await pipe.transform(query, {
      type: 'query',
      metatype: dto,
    })) as T;
    return { value };
  } catch (error) {
    if (!(error instanceof BadRequestException)) throw error;
    const { message } = error.getResponse() as { message: string[] };
    return { errors: message };
  }
}
