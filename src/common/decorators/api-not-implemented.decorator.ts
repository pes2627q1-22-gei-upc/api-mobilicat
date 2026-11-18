import { applyDecorators } from '@nestjs/common';
import {
  ApiExtension,
  ApiNotImplementedResponse,
  type OpenAPIObject,
  type OperationObject,
} from '@nestjs/swagger';

const NOT_IMPLEMENTED_EXTENSION = 'x-not-implemented';
export const NOT_IMPLEMENTED_MARK = '🚧';

type Operation = OperationObject & { [NOT_IMPLEMENTED_EXTENSION]?: boolean };

/**
 * Marks a route whose service still throws NotImplementedException, so the
 * docs flag it (see flagNotImplemented). Remove it once the route works.
 */
export function ApiNotImplemented() {
  return applyDecorators(
    ApiExtension(NOT_IMPLEMENTED_EXTENSION, true),
    ApiNotImplementedResponse({ description: 'Not implemented yet' }),
  );
}

/**
 * Prefixes the summary of the routes marked with ApiNotImplemented. Done on
 * the finished document so that it does not depend on the decorator order.
 */
export function flagNotImplemented(document: OpenAPIObject): void {
  for (const pathItem of Object.values(document.paths)) {
    for (const operation of Object.values(pathItem) as Operation[]) {
      if (operation[NOT_IMPLEMENTED_EXTENSION]) {
        operation.summary =
          `${NOT_IMPLEMENTED_MARK} ${operation.summary ?? ''}`.trim();
      }
    }
  }
}
