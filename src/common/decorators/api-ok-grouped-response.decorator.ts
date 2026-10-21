import { applyDecorators, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiOkResponse, getSchemaPath } from '@nestjs/swagger';

interface ApiOkGroupedResponseOptions {
  /** Each key maps to a list of models (default) or to a single one. */
  isArray?: boolean;
  description?: string;
}

/**
 * Documents a 200 response that is an object keyed by id, the shape the
 * routes without :agencyId use to group their results:
 * `{ [agencyId]: Model[] }`, or `{ [id]: Model }` with `isArray: false`.
 */
export function ApiOkGroupedResponse(
  model: Type<unknown>,
  { isArray = true, description }: ApiOkGroupedResponseOptions = {},
) {
  const item = { $ref: getSchemaPath(model) };
  return applyDecorators(
    ApiExtraModels(model),
    ApiOkResponse({
      description,
      schema: {
        type: 'object',
        additionalProperties: isArray ? { type: 'array', items: item } : item,
      },
    }),
  );
}
