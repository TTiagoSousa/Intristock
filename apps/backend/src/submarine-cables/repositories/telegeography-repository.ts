import { Injectable } from '@nestjs/common';
import {
  TeleGeographyCable,
  TeleGeographyCableFeature,
  TeleGeographyLandingFeature,
} from '../helpers/submarineCableTypes';

const BASE_URL = 'https://www.submarinecablemap.com/api/v3';
const USER_AGENT =
  'IntriStock (self-hosted; https://github.com/TTiagoSousa/Intristock)';
const TIMEOUT_MS = 30_000;

/** O Submarine Cable Map da TeleGeography (JSON público, sem chave; CC BY-NC-SA 3.0). */
@Injectable()
export class TeleGeographyRepository {
  async cables(): Promise<TeleGeographyCableFeature[]> {
    return (await this.get<{ features: TeleGeographyCableFeature[] }>(
      '/cable/cable-geo.json',
    ))!.features;
  }

  async landingPoints(): Promise<TeleGeographyLandingFeature[]> {
    return (await this.get<{ features: TeleGeographyLandingFeature[] }>(
      '/landing-point/landing-point-geo.json',
    ))!.features;
  }

  /** A ficha de um cabo; nula se a TeleGeography não o conhece. */
  cable(id: string): Promise<TeleGeographyCable | null> {
    return this.get<TeleGeographyCable>(
      `/cable/${encodeURIComponent(id)}.json`,
    );
  }

  private async get<T>(path: string): Promise<T | null> {
    const response = await fetch(`${BASE_URL}${path}`, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 404) return null;
    if (!response.ok)
      throw new Error(`TeleGeography ${path}: HTTP ${response.status}`);
    return (await response.json()) as T;
  }
}
