import { ApiProperty } from '@nestjs/swagger';
import { UserResponseDto } from '../../auth/dto/user-response.dto';
import { ReputationResponseDto } from './reputation-response.dto';

/** The account of the caller, with the reputation it has earned. */
export class MyAccountResponseDto extends UserResponseDto {
  @ApiProperty({ type: ReputationResponseDto })
  reputation: ReputationResponseDto;
}
