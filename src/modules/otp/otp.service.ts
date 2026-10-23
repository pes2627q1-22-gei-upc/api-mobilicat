import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';

// how long to wait for OTP response before giving up
const OTP_TIMEOUT_MS = 10_000;

interface GraphQlResponse<T> {
  data?: T;
  errors?: { message: string }[];
}

/**
 * Sends GraphQL queries to OpenTripPlanner (`/otp/gtfs/v1`). OTP already
 * applies the realtime feeds, so its answers include delays, cancellations,
 * vehicle positions and bike availability.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  private readonly url: string;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    this.url = new URL('/otp/gtfs/v1', config.get('OTP_URL')).toString();
  }

  //if OTP is not reachable, throws ServiceUnavailableException
  async query<T>(
    query: string,
    variables: Record<string, unknown> = {},
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(OTP_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error(`OpenTripPlanner is not reachable: ${String(error)}`);
      throw new ServiceUnavailableException('OpenTripPlanner is not reachable');
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `OpenTripPlanner answered ${response.status}`,
      );
    }

    const body = (await response.json()) as GraphQlResponse<T>;
    if (body.errors?.length || !body.data) {
      const message =
        body.errors?.map((error) => error.message).join('; ') ??
        'Empty response';
      this.logger.error(`OpenTripPlanner query failed: ${message}`);
      throw new ServiceUnavailableException('OpenTripPlanner query failed');
    }
    return body.data;
  }
}
