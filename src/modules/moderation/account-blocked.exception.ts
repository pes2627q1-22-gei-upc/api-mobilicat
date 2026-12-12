import { ForbiddenException, HttpStatus } from '@nestjs/common';
import type { RestrictionResponseDto } from './dto/moderation-status-response.dto';
import { ACCOUNT_BLOCKED } from './moderation.constants';

/**
 * 403 for a blocked account that tries to take part in the community. The app
 * shows `restriction` to the user instead of a generic error.
 */
export class AccountBlockedException extends ForbiddenException {
  constructor(readonly restriction: RestrictionResponseDto) {
    super(
      {
        statusCode: HttpStatus.FORBIDDEN,
        errorCode: ACCOUNT_BLOCKED,
        message: 'Your account is blocked from taking part in the community',
        restriction,
      },
      { errorCode: ACCOUNT_BLOCKED },
    );
  }
}
