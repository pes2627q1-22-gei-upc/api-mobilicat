import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import { APPEAL_MAX_LENGTH, APPEAL_MIN_LENGTH } from '../moderation.constants';

export class CreateAppealDto {
  @ApiProperty({
    minLength: APPEAL_MIN_LENGTH,
    maxLength: APPEAL_MAX_LENGTH,
    description: 'Why the account should be unblocked',
  })
  @SanitizeText()
  @IsString()
  @Length(APPEAL_MIN_LENGTH, APPEAL_MAX_LENGTH)
  message: string;
}
