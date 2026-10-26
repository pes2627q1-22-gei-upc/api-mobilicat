import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import type { OtpAgency } from './interfaces/otp-agency.interface';
import { AGENCIES_QUERY } from './queries/agencies.query';

export const OTP_GRAPHQL_PATH = '/otp/gtfs/v1';
/** Needs the ActuatorAPI feature enabled in otp-config.json. */
export const OTP_HEALTH_PATH = '/otp/actuators/health';

interface GraphQlResponse<T> {
  data?: T | null;
  errors?: { message: string }[];
}

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(private readonly http: HttpService) {}

  /**
   * Runs a query against the GTFS GraphQL API. Throws if OTP returns no data;
   * partial errors (e.g. a feed without feed_info) are only logged.
   */
  async graphql<T>(
    query: string,
    variables?: Record<string, unknown>,
  ): Promise<T> {
    const { data: body } = await firstValueFrom(
      this.http.post<GraphQlResponse<T>>(OTP_GRAPHQL_PATH, {
        query,
        variables,
      }),
    );
    const messages = body.errors?.map((error) => error.message) ?? [];

    if (body.data == null) {
      throw new Error(
        `OTP GraphQL query failed: ${messages.join('; ') || 'no data'}`,
      );
    }
    if (messages.length > 0) {
      this.logger.warn(`OTP GraphQL partial errors: ${messages.join('; ')}`);
    }
    return body.data;
  }

  /**
   * Resolves if OTP is ready to serve: its graph is loaded and every real-time
   * updater is primed. Otherwise OTP answers 404 with the updaters it is still
   * waiting for, which becomes the error message.
   */
  async checkHealth(signal?: AbortSignal): Promise<void> {
    try {
      await firstValueFrom(
        this.http.get(OTP_HEALTH_PATH, { responseType: 'text', signal }),
      );
    } catch (error) {
      if (isAxiosError<string>(error) && error.response) {
        const reason = error.response.data?.trim() || error.message;
        throw new Error(
          `OTP is not ready (HTTP ${error.response.status}): ${reason}`,
        );
      }
      throw error;
    }
  }

  /** Every agency of every feed loaded in OTP. */
  async getAgencies(): Promise<OtpAgency[]> {
    const { agencies } = await this.graphql<{ agencies: OtpAgency[] }>(
      AGENCIES_QUERY,
    );
    return agencies;
  }
}
