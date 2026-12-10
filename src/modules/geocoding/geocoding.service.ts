import { Inject, Injectable } from '@nestjs/common';
import type {
  AutocompleteQueryDto,
  GeocodingSearchQueryDto,
} from './dto/geocoding-text-query.dto';
import type {
  GeocodingResponseDto,
  GeocodingResultDto,
} from './dto/geocoding-response.dto';
import type { ReverseGeocodingQueryDto } from './dto/reverse-geocoding-query.dto';
import {
  GEOCODING_PROVIDER,
  type GeocodingProvider,
  type GeocodingResult,
  type GeocodingTextQuery,
} from './interfaces/geocoding-provider.interface';

/** A provider result in our response format. */
export function toGeocodingResultDto(
  result: GeocodingResult,
): GeocodingResultDto {
  const { lon, lat, distance, ...rest } = result;
  return {
    ...rest,
    geom: { type: 'Point', coordinates: [lon, lat] },
    ...(distance === undefined ? {} : { distance }),
  };
}

function toTextQuery(
  query: AutocompleteQueryDto | GeocodingSearchQueryDto,
): GeocodingTextQuery {
  return {
    text: query.q,
    limit: query.limit,
    types: query.types,
    ...(query.lat !== undefined &&
      query.lon !== undefined && { focus: { lat: query.lat, lon: query.lon } }),
  };
}

/**
 * Search and reverse search of addresses and places, through the provider
 * chosen with GEOCODING_PROVIDER. No caching: every call reaches it.
 */
@Injectable()
export class GeocodingService {
  constructor(
    @Inject(GEOCODING_PROVIDER) private readonly provider: GeocodingProvider,
  ) {}

  async autocomplete(
    query: AutocompleteQueryDto,
  ): Promise<GeocodingResponseDto> {
    return this.toResponse(
      await this.provider.autocomplete(toTextQuery(query)),
    );
  }

  async search(query: GeocodingSearchQueryDto): Promise<GeocodingResponseDto> {
    return this.toResponse(await this.provider.search(toTextQuery(query)));
  }

  async reverse(
    query: ReverseGeocodingQueryDto,
  ): Promise<GeocodingResponseDto> {
    return this.toResponse(
      await this.provider.reverse({
        point: { lat: query.lat, lon: query.lon },
        radius: query.radius,
        limit: query.limit,
        types: query.types,
      }),
    );
  }

  private toResponse(results: GeocodingResult[]): GeocodingResponseDto {
    return {
      results: results.map(toGeocodingResultDto),
      attribution: this.provider.attribution,
    };
  }
}
