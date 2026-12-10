import { HttpService } from '@nestjs/axios';
import {
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import type { GeocodingResultType } from '../../enums/geocoding-result-type.enum';
import { rankByTextMatch } from '../../helpers/text-match.helper';
import type {
  GeocodingProvider,
  GeocodingResult,
  GeocodingReverseQuery,
  GeocodingTextQuery,
} from '../../interfaces/geocoding-provider.interface';
import {
  byDistance,
  interleaveByLayer,
  isIcgcFeature,
  layersFor,
  toGeocodingResult,
} from './icgc.mapper';
import type {
  IcgcFeature,
  IcgcFeatureCollection,
} from './icgc-response.interface';

export const ICGC_AUTOCOMPLETE_PATH = '/autocompletar';
export const ICGC_SEARCH_PATH = '/cerca';
export const ICGC_REVERSE_PATH = '/invers';
/** Largest `size` (results per layer) ICGC accepts. */
export const ICGC_MAX_SIZE = 40;
export const ICGC_ATTRIBUTION =
  '© Institut Cartogràfic i Geològic de Catalunya (ICGC)';

type IcgcParams = Record<string, string | number>;

/**
 * Geocoder of the Institut Cartogràfic i Geològic de Catalunya: Catalonia
 * only, no key, answers in Catalan. HTTP client set up in GeocodingModule.
 */
@Injectable()
export class IcgcGeocodingProvider implements GeocodingProvider {
  private readonly logger = new Logger(IcgcGeocodingProvider.name);

  readonly attribution = ICGC_ATTRIBUTION;

  constructor(private readonly http: HttpService) {}

  autocomplete(query: GeocodingTextQuery): Promise<GeocodingResult[]> {
    return this.findByText(ICGC_AUTOCOMPLETE_PATH, query);
  }

  search(query: GeocodingTextQuery): Promise<GeocodingResult[]> {
    return this.findByText(ICGC_SEARCH_PATH, query);
  }

  async reverse(query: GeocodingReverseQuery): Promise<GeocodingResult[]> {
    const features = await this.get(ICGC_REVERSE_PATH, {
      lat: query.point.lat,
      lon: query.point.lon,
      'boundary.circle.radius': query.radius / 1000,
      layers: layersFor(query.types).join(','),
      size: Math.min(query.limit, ICGC_MAX_SIZE),
    });
    // ICGC groups them by layer, not by distance
    return this.toResults(features, query.types)
      .sort(byDistance)
      .slice(0, query.limit);
  }

  private async findByText(
    path: string,
    query: GeocodingTextQuery,
  ): Promise<GeocodingResult[]> {
    const features = await this.get(path, {
      text: query.text,
      layers: layersFor(query.types).join(','),
      // Per layer, then ranked together below. With a focus ICGC weighs
      // distance so much that an exact match far away can come 30th
      // (`carrer de sants` near Plaça de Catalunya): ask for as many as it
      // gives, so our ranking can bring it back. Without a focus ICGC ranks
      // by text, and `limit` per layer is enough.
      size: query.focus ? ICGC_MAX_SIZE : Math.min(query.limit, ICGC_MAX_SIZE),
      ...(query.focus && {
        'focus.point.lat': query.focus.lat,
        'focus.point.lon': query.focus.lon,
      }),
    });
    const results = this.toResults(interleaveByLayer(features), query.types);
    // With a focus, of two equally good matches the nearer one goes first
    return rankByTextMatch(
      results,
      query.text,
      (result) => result.label,
      query.focus && byDistance,
    ).slice(0, query.limit);
  }

  private toResults(
    features: readonly IcgcFeature[],
    types: readonly GeocodingResultType[] | undefined,
  ): GeocodingResult[] {
    return features
      .map(toGeocodingResult)
      .filter(
        (result): result is GeocodingResult =>
          result !== null && (!types?.length || types.includes(result.type)),
      );
  }

  /**
   * GET to ICGC. Any failure is a 503 with a neutral message; the log gets
   * the operation and the cause, never the query (personal data).
   */
  private async get(path: string, params: IcgcParams): Promise<IcgcFeature[]> {
    let body: IcgcFeatureCollection;
    try {
      ({ data: body } = await firstValueFrom(
        this.http.get<IcgcFeatureCollection>(path, { params }),
      ));
    } catch (error) {
      const status = isAxiosError(error) ? error.response?.status : undefined;
      if (status === HttpStatus.TOO_MANY_REQUESTS) {
        this.logger.warn(`ICGC geocoder ${path} rate limited us (429)`);
        throw new ServiceUnavailableException(
          'Geocoding service is busy, try again later',
        );
      }
      const cause =
        status !== undefined
          ? `status ${status}`
          : error instanceof Error
            ? error.message
            : String(error);
      this.logger.error(`ICGC geocoder ${path} failed: ${cause}`);
      throw new ServiceUnavailableException(
        'Geocoding service is not reachable',
      );
    }

    const entries: unknown = body?.features;
    if (!Array.isArray(entries)) {
      this.logger.error(`ICGC geocoder ${path} returned no feature list`);
      throw new ServiceUnavailableException(
        'Geocoding service returned an invalid response',
      );
    }
    // One broken entry is skipped; the others are still answered
    const features = entries.filter(isIcgcFeature);
    if (features.length < entries.length) {
      this.logger.warn(
        `ICGC geocoder ${path} sent ${entries.length - features.length} ` +
          'malformed features, skipped',
      );
    }
    return features;
  }
}
