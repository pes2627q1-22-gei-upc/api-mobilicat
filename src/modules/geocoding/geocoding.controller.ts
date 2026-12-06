import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Auth } from '../auth/decorators/auth.decorator';
import {
  AutocompleteQueryDto,
  GeocodingSearchQueryDto,
} from './dto/geocoding-text-query.dto';
import { GeocodingResponseDto } from './dto/geocoding-response.dto';
import { ReverseGeocodingQueryDto } from './dto/reverse-geocoding-query.dto';
import { GeocodingService } from './geocoding.service';

// Decorators apply bottom up: @Auth() adds its guard first, so the throttler
// runs after it and counts requests per user.
@ApiTags('geocoding')
@Controller('geocoding')
@UseGuards(ThrottlerGuard)
@Auth()
@ApiBadRequestResponse({ description: 'Invalid query' })
@ApiTooManyRequestsResponse({ description: 'Too many requests' })
@ApiServiceUnavailableResponse({
  description: 'The geocoding service is not reachable or failed',
})
export class GeocodingController {
  constructor(private readonly geocodingService: GeocodingService) {}

  @Get('autocomplete')
  @ApiOperation({
    summary: 'Suggestions while typing',
    description:
      'Addresses and places that match a partial text, for a search bar. ' +
      'Call it after a short pause in typing (~250 ms) and ignore answers ' +
      'to older texts. Every result has its coordinates.' +
      '\n\nSend `lat` and `lon` (the user or the centre of the map) ' +
      'whenever the app has them: without them, nearby results do not come ' +
      "first. Without the user's location, a point near their home or a " +
      'place they often go to is better than none.',
  })
  @ApiOkResponse({ type: GeocodingResponseDto })
  autocomplete(
    @Query() query: AutocompleteQueryDto,
  ): Promise<GeocodingResponseDto> {
    return this.geocodingService.autocomplete(query);
  }

  @Get('search')
  @ApiOperation({
    summary: 'Search an address or a place',
    description:
      'Addresses and places that match a text, best match first. For when ' +
      'the user submits the search.' +
      '\n\nSend `lat` and `lon` (the user or the centre of the map) ' +
      'whenever the app has them: without them, nearby results do not come ' +
      "first. Without the user's location, a point near their home or a " +
      'place they often go to is better than none.',
  })
  @ApiOkResponse({ type: GeocodingResponseDto })
  search(
    @Query() query: GeocodingSearchQueryDto,
  ): Promise<GeocodingResponseDto> {
    return this.geocodingService.search(query);
  }

  @Get('reverse')
  @ApiOperation({
    summary: 'What is at a point',
    description:
      'Addresses and places within radius meters of the point, nearest ' +
      'first, with their distance. An empty list when there is none.',
  })
  @ApiOkResponse({ type: GeocodingResponseDto })
  reverse(
    @Query() query: ReverseGeocodingQueryDto,
  ): Promise<GeocodingResponseDto> {
    return this.geocodingService.reverse(query);
  }
}
