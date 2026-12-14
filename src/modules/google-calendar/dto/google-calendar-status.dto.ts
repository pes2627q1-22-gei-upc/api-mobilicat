import { ApiProperty } from '@nestjs/swagger';

export class GoogleCalendarStatusDto {
  @ApiProperty({
    description: 'False if this server has no Google credentials',
  })
  available: boolean;

  @ApiProperty({
    description:
      'Whether we can write in the calendar of the user. Goes back to false ' +
      'if Google stops accepting the permission',
  })
  connected: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'marta@example.com',
    description: 'Google account connected, if known',
  })
  account: string | null;
}
