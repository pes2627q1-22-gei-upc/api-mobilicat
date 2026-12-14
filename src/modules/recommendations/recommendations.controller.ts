import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { RecommendationsResponseDto } from './dto/recommendations-response.dto';
import { RecommendationsService } from './recommendations.service';

@ApiTags('recommendations')
@Controller('users/me/recommendations')
@Auth()
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  @Get()
  @ApiOperation({
    summary: 'Trips recommended to me now',
    description:
      'The trips the user usually makes around this time of this weekday, ' +
      'from the ones sent to `POST /me/trip-history`, with the departure to ' +
      'take today. The closest to its usual time goes first. A trip started ' +
      'a moment ago is left out. Empty if there is none now or the user has ' +
      'the recommendations off.',
  })
  @ApiOkResponse({ type: RecommendationsResponseDto })
  find(
    @AuthUser('userId') userId: string,
  ): Promise<RecommendationsResponseDto> {
    return this.recommendations.find(userId);
  }
}
