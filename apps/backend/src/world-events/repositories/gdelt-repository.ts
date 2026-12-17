import { Injectable } from '@nestjs/common';
import { parseGdeltEvents } from '../helpers/parseGdeltEvents';
import { unzipSingle } from '../helpers/unzipSingle';
import { WorldEvent } from '../helpers/worldEventTypes';

const BASE_URL = 'https://data.gdeltproject.org/gdeltv2';
const TIMEOUT_MS = 20_000;

/** Os ficheiros do GDELT 2.0: um por quarto de hora, públicos e sem chave. */
@Injectable()
export class GdeltRepository {
  /** O quarto de hora do último ficheiro dos eventos (YYYYMMDDHHMMSS), do `lastupdate.txt`. */
  async latestStamp(): Promise<string> {
    const response = await fetch(`${BASE_URL}/lastupdate.txt`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok)
      throw new Error(`GDELT lastupdate: HTTP ${response.status}`);
    const text = await response.text();
    const stamp = text.match(/\/(\d{14})\.export\.CSV\.zip/)?.[1];
    if (!stamp) throw new Error('GDELT lastupdate sem o ficheiro dos eventos');
    return stamp;
  }

  /** Os eventos de um quarto de hora; nulo quando o ficheiro não existe (o GDELT às vezes salta um). */
  async events(stamp: string): Promise<WorldEvent[] | null> {
    const response = await fetch(`${BASE_URL}/${stamp}.export.CSV.zip`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 404) return null;
    if (!response.ok)
      throw new Error(`GDELT ${stamp}: HTTP ${response.status}`);
    const zip = Buffer.from(await response.arrayBuffer());
    return parseGdeltEvents(unzipSingle(zip).toString('utf8'));
  }
}
