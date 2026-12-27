import { lookup, LookupAddress, LookupAllOptions } from 'node:dns';
import { isBlockedAddress } from './isBlockedAddress';

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

/**
 * O `lookup` com que o pedido ao solidtime se liga: resolve o host e só devolve os endereços se
 * todos forem permitidos (`isBlockedAddress`). A verificação e a ligação usam a mesma resolução,
 * por isso um DNS que mude a resposta entre as duas (DNS rebinding) não leva o pedido para o
 * loopback ou para os metadados da cloud. O Host e o SNI continuam a ser o nome; a LAN passa.
 */
export function safeLookup(
  hostname: string,
  options: object,
  callback: LookupCallback,
) {
  const wantsAll = (options as { all?: boolean }).all === true;
  const resolve: LookupAllOptions = { ...options, all: true, verbatim: true };
  lookup(hostname, resolve, (error, addresses) => {
    if (error) return callback(error, wantsAll ? [] : '');
    if (
      addresses.length === 0 ||
      addresses.some(({ address }) => isBlockedAddress(address))
    ) {
      const refused: NodeJS.ErrnoException = new Error(
        `O endereço de ${hostname} não é permitido`,
      );
      refused.code = 'EACCES';
      return callback(refused, wantsAll ? [] : '');
    }
    if (wantsAll) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
}
