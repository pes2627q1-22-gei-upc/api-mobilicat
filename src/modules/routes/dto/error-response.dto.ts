import { ApiProperty } from '@nestjs/swagger';

// Bodies of the error answers of GET /routes, as Nest sends them. Only for
// the docs: the controller never builds them by hand.

/** 400: the query did not pass validation. */
export class RoutesBadRequestResponseDto {
  @ApiProperty({ type: 'integer', example: 400, description: 'Always 400' })
  statusCode: number;

  @ApiProperty({ example: 'Bad Request', description: 'Always `Bad Request`' })
  error: string;

  @ApiProperty({
    type: String,
    isArray: true,
    example: ['time must include a UTC offset'],
    description:
      'One message per problem found, in English, meant for developers. ' +
      'Each starts with the name of the parameter. A parameter can have ' +
      'more than one, and several parameters can fail at once',
  })
  message: string[];
}

/** 503: the route planner did not answer. */
export class RoutesServiceUnavailableResponseDto {
  @ApiProperty({ type: 'integer', example: 503, description: 'Always 503' })
  statusCode: number;

  @ApiProperty({
    example: 'Service Unavailable',
    description: 'Always `Service Unavailable`',
  })
  error: string;

  @ApiProperty({
    example: 'The route planner is not available',
    description: 'What went wrong, in English, meant for developers',
  })
  message: string;
}
