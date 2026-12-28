import axios from 'axios';
import { PrismaAppSettingRepository } from '../repositories/prisma/prisma-app-setting-repository';
import { ApiKind } from './apiProviders';
import { getApiConfig } from './getApiConfig';

export type ApiHealthStatus =
  | 'online'
  | 'key_rejected'
  | 'offline'
  | 'unconfigured';

export interface ApiHealth {
  kind: ApiKind;
  status: ApiHealthStatus;
  latencyMs: number | null;
  httpStatus: number | null;
  checkedAt: string;
}

// O pedido mais pequeno de cada API que precisa da chave: uma cotação, um país
const PROBES: Record<ApiKind, (url: string, key: string) => Promise<unknown>> =
  {
    currency: (url, key) =>
      axios.get(`${url}/latest`, {
        params: { base: 'USD', symbols: 'EUR', api_key: key },
        timeout: 8_000,
      }),
    country: (url, key) =>
      axios.get(`${url}/countries/PT`, {
        headers: { 'X-CSCAPI-KEY': key },
        timeout: 8_000,
      }),
    // Pública: a lista com uma só firma
    propfirm: (url) =>
      axios.get(`${url}/firms`, { params: { per_page: 1 }, timeout: 8_000 }),
    // Pública com chave opcional: o ping recusa uma chave errada (401)
    exchange: (url, key) =>
      axios.get(`${url}/ping`, {
        headers: key ? { 'x-cg-demo-api-key': key } : {},
        timeout: 8_000,
      }),
    // As ameaças: o pedido mais pequeno de cada uma
    abusech: (url, key) =>
      axios.post(
        `${url}/`,
        { query: 'tag_info', tag: 'Emotet', limit: 1 },
        { headers: { 'Auth-Key': key }, timeout: 8_000 },
      ),
    otx: (url, key) =>
      axios.get(`${url}/user/me`, {
        headers: { 'X-OTX-API-KEY': key },
        timeout: 8_000,
      }),
    cloudflare: (url, key) =>
      axios.get(`${url}/radar/attacks/layer7/top/attacks`, {
        // O Radar recusa (400) sem o período
        params: { limit: 1, dateRange: '1d' },
        headers: { Authorization: `Bearer ${key}` },
        timeout: 8_000,
      }),
    // A lista dos modelos (não gasta tokens); uma chave errada dá 401
    anthropic: (url, key) =>
      axios.get(`${url}/models`, {
        params: { limit: 1 },
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        timeout: 8_000,
      }),
  };

/** Se a API responde com a chave guardada, e em quanto tempo. */
export async function checkApiHealth(
  kind: ApiKind,
  repository: PrismaAppSettingRepository,
): Promise<ApiHealth> {
  const checkedAt = new Date().toISOString();
  const result = (
    status: ApiHealthStatus,
    latencyMs: number | null = null,
    httpStatus: number | null = null,
  ) => ({
    kind,
    status,
    latencyMs,
    httpStatus,
    checkedAt,
  });

  let config: { url: string; key: string };
  try {
    config = await getApiConfig(kind, repository);
  } catch {
    return result('unconfigured');
  }

  const started = Date.now();
  try {
    await PROBES[kind](config.url, config.key);
    return result('online', Date.now() - started, 200);
  } catch (error) {
    const httpStatus = axios.isAxiosError(error)
      ? (error.response?.status ?? null)
      : null;
    const rejected = httpStatus === 401 || httpStatus === 403;
    return result(
      rejected ? 'key_rejected' : 'offline',
      Date.now() - started,
      httpStatus,
    );
  }
}

/** As APIs todas ao mesmo tempo, e o que já está no catálogo. */
export async function getApisHealth(repository: PrismaAppSettingRepository) {
  const [
    currency,
    country,
    propfirm,
    exchange,
    abusech,
    otx,
    cloudflare,
    anthropic,
    catalog,
    ratesUpdatedAt,
  ] = await Promise.all([
    checkApiHealth('currency', repository),
    checkApiHealth('country', repository),
    checkApiHealth('propfirm', repository),
    checkApiHealth('exchange', repository),
    checkApiHealth('abusech', repository),
    checkApiHealth('otx', repository),
    checkApiHealth('cloudflare', repository),
    checkApiHealth('anthropic', repository),
    repository.countCatalog(),
    repository.lastRatesUpdate(),
  ]);
  return {
    currency,
    country,
    propfirm,
    exchange,
    abusech,
    otx,
    cloudflare,
    anthropic,
    catalog: {
      ...catalog,
      ratesUpdatedAt: ratesUpdatedAt?.toISOString() ?? null,
    },
  };
}
