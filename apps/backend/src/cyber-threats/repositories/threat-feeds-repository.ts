import { Injectable } from '@nestjs/common';

const USER_AGENT =
  'IntriStock (self-hosted; https://github.com/TTiagoSousa/Intristock)';
const TIMEOUT_MS = 60_000;
// As sem chave
const FEODO_URL = 'https://feodotracker.abuse.ch/downloads/ipblocklist.json';
const C2INTEL_URL =
  'https://raw.githubusercontent.com/drb-ra/C2IntelFeeds/master/feeds/IPC2s-30day.csv';
const BLOCKLIST_URL = (service: string) =>
  `https://lists.blocklist.de/lists/${service}.txt`;
const OPENPHISH_URL = 'https://openphish.com/feed.txt';
const RANSOMWARE_URL = 'https://api.ransomware.live/v2/recentvictims';
// O URLhaus usa a mesma Auth-Key do abuse.ch que o ThreatFox
const URLHAUS_URL = 'https://urlhaus-api.abuse.ch/v1/urls/recent/limit/1000/';
// Os pares do Cloudflare Radar: os do último dia, no máximo 5 por país de origem
const RADAR_QUERY = 'limit=40&limitPerLocation=5&dateRange=1d&format=json';
// O OTX às páginas: no máximo estas, dos pulses mexidos nos últimos dias
const OTX_PAGES = 10;
const OTX_DAYS = 7;

/** Os feeds de ameaças: o Feodo e o C2IntelFeeds sem chave, o ThreatFox e o OTX com a de cada um. */
@Injectable()
export class ThreatFeedsRepository {
  async feodo(): Promise<unknown> {
    return (await this.request(FEODO_URL)).json();
  }

  async c2intel(): Promise<string> {
    return (await this.request(C2INTEL_URL)).text();
  }

  async blocklist(service: string): Promise<string> {
    return (await this.request(BLOCKLIST_URL(service))).text();
  }

  async openphish(): Promise<string> {
    return (await this.request(OPENPHISH_URL)).text();
  }

  async ransomware(): Promise<unknown> {
    return (await this.request(RANSOMWARE_URL)).json();
  }

  async urlhaus(key: string): Promise<unknown> {
    return (
      // A API passou a pedir GET (um POST dá 405, «http_get_expected»)
      (await this.request(URLHAUS_URL, { headers: { 'Auth-Key': key } })).json()
    );
  }

  async attackPairs(url: string, key: string, layer: 3 | 7): Promise<unknown> {
    return (
      await this.request(
        `${url}/radar/attacks/layer${layer}/top/attacks?${RADAR_QUERY}`,
        { headers: { Authorization: `Bearer ${key}` } },
      )
    ).json();
  }

  async threatfox(url: string, key: string): Promise<unknown> {
    return (
      await this.request(`${url}/`, {
        method: 'POST',
        headers: { 'Auth-Key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'get_iocs', days: 1 }),
      })
    ).json();
  }

  async otxPulses(url: string, key: string): Promise<unknown[]> {
    const since = new Date(
      Date.now() - OTX_DAYS * 24 * 60 * 60_000,
    ).toISOString();
    const pulses: unknown[] = [];
    for (let page = 1; page <= OTX_PAGES; page += 1) {
      const query = new URLSearchParams({
        modified_since: since,
        limit: '20',
        page: String(page),
      });
      const body = (await (
        await this.request(`${url}/pulses/subscribed?${query}`, {
          headers: { 'X-OTX-API-KEY': key },
        })
      ).json()) as { results?: unknown[]; next?: string | null };
      pulses.push(...(body.results ?? []));
      if (!body.next) break;
    }
    return pulses;
  }

  private async request(url: string, init: RequestInit = {}) {
    const response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json, text/plain',
        'User-Agent': USER_AGENT,
        ...(init.headers as Record<string, string>),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok)
      throw new Error(`${new URL(url).host}: HTTP ${response.status}`);
    return response;
  }
}
