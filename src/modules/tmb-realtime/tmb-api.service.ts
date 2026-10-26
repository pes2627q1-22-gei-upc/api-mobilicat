import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import type { TmbPrediction } from './interfaces/tmb-prediction.interface';

const TMB_API_URL = 'https://api.tmb.cat/v1';
const TMB_TIMEOUT_MS = 20_000;

//This file gets TMB's response and transforms it into a normalized format called TmbPrediction.
//We do this to get rid of the TMB-specific fields and to have a single format for both buses and metros, which are different in TMB's API.

/** Response of `/itransit/bus/parades`: every bus stop at once. */
interface BusStopsResponse {
  parades: {
    codi_parada: string;
    linies_trajectes: {
      /** `amb` for the AMB lines (e.g. night buses) TMB also returns. */
      transit_namespace?: string;
      /** Internal number of the line (206 for the H6): not in the GTFS. */
      codi_linia: number;
      /** Name of the line (`H6`, `V15`, `47`): route_short_name in the GTFS. */
      nom_linia: string;
      desti_trajecte: string;
      propers_busos: { temps_arribada: number }[];
    }[];
  }[];
}

/** Response of `/itransit/metro/estacions`: every metro station at once. */
interface MetroStationsResponse {
  linies: {
    nom_linia: string;
    estacions: {
      codi_estacio: number;
      linies_trajectes: {
        desti_trajecte: string;
        /** codi_servei identifies the train at every station. */
        propers_trens: { codi_servei?: string; temps_arribada: number }[];
      }[];
    }[];
  }[];
}

/**
 * Client of TMB's realtime API (iTransit): the next arrivals at every bus
 * stop and metro station, in two requests.
 */
@Injectable()
export class TmbApiService {
  private readonly appId: string;
  private readonly appKey: string;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    this.appId = config.get('TMB_APP_ID', { infer: true });
    this.appKey = config.get('TMB_APP_KEY', { infer: true });
  }

  // Returns true if the TMB API credentials are set, false otherwise. The
  // TMB realtime feed is off if they are not set.
  isConfigured(): boolean {
    return this.appId !== '' && this.appKey !== '';
  }

  // Downloads the GTFS dataset of TMB, which is used to build the OTP graph.
  async downloadGtfs(): Promise<Uint8Array> {
    const response = await this.request('/static/datasets/gtfs.zip');
    return new Uint8Array(await response.arrayBuffer());
  }

  /** Next arrivals of TMB buses and metros. */
  async fetchPredictions(): Promise<TmbPrediction[]> {
    const [bus, metro] = await Promise.all([
      this.getJson<BusStopsResponse>('/itransit/bus/parades'),
      this.getJson<MetroStationsResponse>('/itransit/metro/estacions'),
    ]);
    const predictions: TmbPrediction[] = [];

    for (const stop of bus.parades) {
      for (const line of stop.linies_trajectes) {
        // AMB buses have their own GTFS-RT feed
        if (line.transit_namespace === 'amb') {
          continue;
        }
        for (const next of line.propers_busos) {
          predictions.push({
            stopCode: stop.codi_parada,
            line: line.nom_linia,
            destination: line.desti_trajecte,
            arrival: new Date(next.temps_arribada),
          });
        }
      }
    }

    for (const line of metro.linies) {
      for (const station of line.estacions) {
        for (const route of station.linies_trajectes) {
          for (const next of route.propers_trens) {
            predictions.push({
              stopCode: String(station.codi_estacio),
              line: line.nom_linia,
              destination: route.desti_trajecte,
              arrival: new Date(next.temps_arribada),
              vehicleId: next.codi_servei,
            });
          }
        }
      }
    }
    return predictions;
  }

  private async getJson<T>(path: string): Promise<T> {
    const response = await this.request(path);
    return (await response.json()) as T;
  }

  private async request(path: string): Promise<Response> {
    const url = new URL(`${TMB_API_URL}${path}`);
    url.searchParams.set('app_id', this.appId);
    url.searchParams.set('app_key', this.appKey);
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TMB_TIMEOUT_MS),
    });
    if (!response.ok) {
      // Never log the URL: it carries the credentials
      throw new Error(`TMB answered ${response.status} to ${path}`);
    }
    return response;
  }
}
