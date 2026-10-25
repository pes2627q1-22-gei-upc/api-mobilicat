import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** Identity of the API and its entry points. */
export class DiscoveryResponseDto {
  @Expose()
  @ApiProperty({ example: 'Mobilicat API' })
  name: string;

  @Expose()
  @ApiProperty({ example: '0.0.1' })
  version: string;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: '/docs',
    description: 'Null when Swagger is disabled',
  })
  docs: string | null;

  @Expose()
  @ApiProperty({ example: '/health' })
  health: string;

  @Expose()
  @ApiProperty({ example: '/health/ready' })
  readiness: string;
}
