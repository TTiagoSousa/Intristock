import type { BrokerConnection } from 'src/generated/prisma/client/client';
import type { PrismaPersonalPortfolioRepository } from '../../repositories/prisma/prisma-personal-portfolio-repository';
import type { PrismaBrokerAllocationRepository } from '../../repositories/prisma/prisma-broker-allocation-repository';
import { ensureCashPortfolio, ensureInvestPortfolio } from '../syncTrading212';
import { ensureBybitPortfolio } from '../bybit/syncBybit';
import { serializeByKey } from '../serializeByKey';
import { allocationTarget, isPositionRow, pairKey } from './allocationTarget';

type Connection = Pick<BrokerConnection, 'id' | 'userId' | 'platformId' | 'externalAccountId' | 'provider'>;

/**
 * Põe cada linha que a ligação importou no portefólio dela (`allocationTarget`): as escolhas do ativo e da moeda, as
 * escolhidas à mão e, no resto, os da corretora. Com `reset` volta tudo aos da corretora (antes de apagar a ligação,
 * para o que foi importado não ficar solto num portefólio manual). Devolve os portefólios que mudaram.
 *
 * Uma de cada vez por ligação: uma sincronização que leu as escolhas antigas não desfaz depois uma escolha acabada de
 * gravar (a que vem a seguir lê as novas).
 */
export function applyBrokerAllocations(
  connection: Connection,
  portfolios: PrismaPersonalPortfolioRepository,
  allocations: PrismaBrokerAllocationRepository,
  options: { reset?: boolean } = {},
): Promise<string[]> {
  return serializeByKey(`broker-allocation:${connection.id}`, () => apply(connection, portfolios, allocations, options));
}

// As stablecoins do dólar: num negócio com uma delas, quem manda é a outra moeda (o BTC de um BTCUSDT)
const STABLE = ['USDT', 'USDC', 'FDUSD', 'BUSD', 'DAI', 'TUSD', 'USDP', 'USDE', 'USD1', 'RLUSD'];

async function apply(
  connection: Connection,
  portfolios: PrismaPersonalPortfolioRepository,
  allocations: PrismaBrokerAllocationRepository,
  options: { reset?: boolean },
): Promise<string[]> {
  const [rows, saved] = await Promise.all([
    allocations.findImportedRows(connection.id),
    options.reset ? Promise.resolve([]) : allocations.findAllocations(connection.id),
  ]);
  if (!rows.length) return [];
  if (options.reset) await allocations.unpinAll(connection.id);

  const choices = { assets: new Map<string, string>(), currencies: new Map<string, string>() };
  for (const allocation of saved) {
    if (allocation.assetId) choices.assets.set(allocation.assetId, allocation.portfolioId);
    else if (allocation.currencyId) choices.currencies.set(allocation.currencyId, allocation.portfolioId);
  }

  // Os da corretora: na Trading 212 o das posições e o do dinheiro de cada moeda; na Bybit um só
  // (criados se ainda não houver)
  let fallback: (row: (typeof rows)[number]) => string;
  const bybit = connection.provider === 'bybit';
  if (bybit) {
    const spotId = (await ensureBybitPortfolio(connection, portfolios)).id;
    fallback = () => spotId;
  } else {
    const investId = rows.some(isPositionRow) ? (await ensureInvestPortfolio(connection, portfolios)).id : '';
    const cashIds = new Map<string, string>();
    for (const row of rows)
      if (!isPositionRow(row) && !cashIds.has(row.currencyId))
        cashIds.set(row.currencyId, (await ensureCashPortfolio(connection, row.currency.shortCode, portfolios)).id);
    fallback = (row) => (isPositionRow(row) ? investId : cashIds.get(row.currencyId)!);
  }

  // Na Bybit as pernas de um negócio (a moeda que se dá, a comissão) vão com a que se recebe ou vende
  // (`trade:1`): um negócio nunca fica partido entre dois portefólios. No livro da conta unificada nenhuma perna é a
  // principal: manda a que tem portefólio escolhido (a moeda que não é uma stablecoin primeiro)
  const targets = new Map<string, string>();
  const targetOf = (row: (typeof rows)[number]) =>
    allocationTarget(options.reset ? { ...row, allocationPinned: false } : row, choices, fallback);
  const keyOf = (row: (typeof rows)[number]) => (row.externalId ? pairKey(row.externalId, row.externalType) : null);
  if (bybit) {
    const groups = new Map<string, (typeof rows)[number][]>();
    for (const row of rows) {
      const key = keyOf(row);
      if (key) groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    for (const [key, legs] of groups) {
      const main = legs.find((row) => row.externalId === key);
      if (main) {
        targets.set(key, targetOf(main));
        continue;
      }
      if (legs.length < 2) continue;
      const chosen = legs
        .filter((row) => targetOf(row) !== fallback(row))
        .sort((a, b) => Number(STABLE.includes(a.asset.ticker?.toUpperCase() ?? '')) - Number(STABLE.includes(b.asset.ticker?.toUpperCase() ?? '')));
      targets.set(key, chosen.length ? targetOf(chosen[0]) : fallback(legs[0]));
    }
  }

  const moves = new Map<string, string[]>();
  const changed = new Set<string>();
  for (const row of rows) {
    const key = keyOf(row);
    const main = bybit && key && !(row.allocationPinned && !options.reset) ? targets.get(key) : undefined;
    const target = main ?? targetOf(row);
    if (target === row.portfolioId) continue;
    moves.set(target, [...(moves.get(target) ?? []), row.id]);
    changed.add(target).add(row.portfolioId);
  }
  await allocations.moveRows(moves);
  return [...changed];
}
