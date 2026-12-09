import {
  type ArgumentMetadata,
  Injectable,
  ParseUUIDPipe,
} from '@nestjs/common';

/**
 * ParseUUIDPipe that also lowercases the id. Postgres returns UUIDs in
 * lowercase, so ids compared as strings (maps, responses) then always match.
 */
@Injectable()
export class ParseCanonicalUuidPipe extends ParseUUIDPipe {
  async transform(
    value: string,
    metadata: ArgumentMetadata,
  ): Promise<string | null | undefined> {
    // null or undefined only with the `optional` option
    const uuid = await super.transform(value, metadata);
    return uuid?.toLowerCase();
  }
}
