import { BlockList, isIP } from 'node:net';

// Para onde o servidor nunca vai: ele próprio (loopback), o link-local (169.254/16, onde estão os
// metadados das clouds, e fe80::/10), o «qualquer» (0.0.0.0, ::) e o multicast. A LAN fica: o
// solidtime costuma estar lá.
const BLOCKED = new BlockList();
BLOCKED.addSubnet('0.0.0.0', 8, 'ipv4');
BLOCKED.addSubnet('127.0.0.0', 8, 'ipv4');
BLOCKED.addSubnet('169.254.0.0', 16, 'ipv4');
BLOCKED.addSubnet('224.0.0.0', 4, 'ipv4');
BLOCKED.addAddress('255.255.255.255', 'ipv4');
BLOCKED.addAddress('::', 'ipv6');
BLOCKED.addAddress('::1', 'ipv6');
BLOCKED.addSubnet('fe80::', 10, 'ipv6');
BLOCKED.addSubnet('ff00::', 8, 'ipv6');

/** Se o servidor não pode ir a este IP (loopback, link-local, 0.0.0.0/::, multicast; não é um IP). */
export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return BLOCKED.check(address, 'ipv4');
  if (family === 6) {
    // ::ffff:127.0.0.1 é o 127.0.0.1
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return BLOCKED.check(mapped[1], 'ipv4');
    return BLOCKED.check(address, 'ipv6');
  }
  return true;
}
