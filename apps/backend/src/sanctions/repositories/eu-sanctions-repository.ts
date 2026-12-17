import { Injectable } from '@nestjs/common';
import { EuSanctionsRegime } from '../helpers/sanctionTypes';

const URL = 'https://www.sanctionsmap.eu/api/v1/regime';
const USER_AGENT =
  'IntriStock (self-hosted; https://github.com/TTiagoSousa/Intristock)';
const TIMEOUT_MS = 30_000;

/** O EU Sanctions Map da Comissão Europeia (JSON público, sem chave): os regimes da UE e os da ONU que a UE aplica. */
@Injectable()
export class EuSanctionsRepository {
  async regimes(): Promise<EuSanctionsRegime[]> {
    const response = await fetch(URL, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok)
      throw new Error(`EU Sanctions Map: HTTP ${response.status}`);
    const body = (await response.json()) as { data?: EuSanctionsRegime[] };
    if (!Array.isArray(body.data))
      throw new Error('EU Sanctions Map: resposta sem regimes');
    return body.data;
  }
}
