import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { safeLookup } from './safeLookup';

// Uma página do solidtime tem até 500 registos: isto chega e não deixa um servidor encher a memória
const MAX_BODY_BYTES = 32 * 1024 * 1024;

export interface SafeResponse {
  status: number;
  header: (name: string) => string | null;
  body: string;
}

/**
 * Um GET que se liga só a endereços permitidos (`safeLookup`, na mesma resolução com que liga) e
 * não segue redirecionamentos (um 3xx volta como está). Para os pedidos ao solidtime.
 */
export function safeGet(
  url: URL,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<SafeResponse> {
  const request =
    url.protocol === 'https:'
      ? httpsRequest
      : url.protocol === 'http:'
        ? httpRequest
        : null;
  if (!request) return Promise.reject(new Error('Protocolo não suportado'));

  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: 'GET',
        headers,
        lookup: safeLookup,
        signal: AbortSignal.timeout(timeoutMs),
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BODY_BYTES) {
            req.destroy(new Error('Resposta grande demais'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            header: (name) => {
              const value = res.headers[name.toLowerCase()];
              return Array.isArray(value)
                ? (value[0] ?? null)
                : (value ?? null);
            },
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
        res.on('error', reject);
      },
    );
    req.on('error', reject);
    req.end();
  });
}
