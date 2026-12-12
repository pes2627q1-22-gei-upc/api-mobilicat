import { ApiProperty } from '@nestjs/swagger';

export class ReportCreatedResponseDto {
  @ApiProperty({ format: 'uuid' })
  reportId: string;
}
