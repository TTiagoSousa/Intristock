import { isIP } from 'node:net';
import { lookup } from 'node:dns/promises';
import { isBlockedAddress } from './isBlockedAddress';

// O mesmo host não se resolve a cada pedido de uma sincronização
const CACHE_MS = 60 * 1000;
const cache = new Map<string, { ok: boolean; at: number }>();

/**
 * Se o host de um endereço é um a que o servidor pode ir: resolve-o (todos os endereços) e recusa
 * se algum for loopback, link-local, 0.0.0.0/:: ou multicast. Um host que não resolve também não.
 *
 * É só o aviso cedo (e o caso de um IP escrito no endereço, que não passa por DNS): o pedido em
 * si liga-se pelo `safeLookup`, que volta a ver os endereços na resolução com que se liga — sem
 * isso, o DNS podia responder uma coisa aqui e outra no pedido (DNS rebinding).
 */
export async function isPublicHost(hostname: string): Promise<boolean> {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const cached = cache.get(host);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.ok;
  let ok: boolean;
  if (host === 'localhost' || host.endsWith('.localhost')) ok = false;
  else if (isIP(host)) ok = !isBlockedAddress(host);
  else {
    try {
      const addresses = await lookup(host, { all: true, verbatim: true });
      ok =
        addresses.length > 0 &&
        addresses.every(({ address }) => !isBlockedAddress(address));
    } catch {
      ok = false;
    }
  }
  cache.set(host, { ok, at: Date.now() });
  return ok;
}
