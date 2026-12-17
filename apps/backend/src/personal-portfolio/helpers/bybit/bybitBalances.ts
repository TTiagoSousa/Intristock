import { CASH_SIGN, POSITION_SIGN } from '../portfolioLedger';

const clean = (value: number) => Math.round(value * 1e12) / 1e12;

/**
 * Quanto há de cada moeda pelas linhas importadas: nas cripto as compras somam, as vendas
 * tiram e os acertos já trazem o sinal; no dinheiro (`cash`, os euros) pelos movimentos.
 */
export function ledgerQuantities(rows: { kind: string; quantity: number; ticker: string | null; cash?: boolean }[]) {
  const quantities = new Map<string, number>();
  for (const row of rows) {
    const sign = row.cash ? CASH_SIGN[row.kind] : POSITION_SIGN[row.kind];
    if (!sign || !row.ticker) continue;
    const coin = row.ticker.toUpperCase();
    quantities.set(coin, clean((quantities.get(coin) ?? 0) + sign * row.quantity));
  }
  return quantities;
}

/**
 * O que falta para as linhas baterem com o saldo da corretora, por moeda: o que já lá
 * estava antes do histórico que a API dá, os juros do Earn, as conversões, os airdrops…
 * Acerta até à última casa da Bybit (8): só o ruído das contas (abaixo de 1e-10) não conta.
 */
export function balanceDiffs(ledger: Map<string, number>, balances: Map<string, number>) {
  const diffs: { coin: string; diff: number }[] = [];
  const coins = new Set([...ledger.keys(), ...[...balances.keys()].map((coin) => coin.toUpperCase())]);
  const balanceOf = (coin: string) =>
    [...balances].filter(([key]) => key.toUpperCase() === coin).reduce((sum, [, value]) => sum + value, 0);
  for (const coin of [...coins].sort()) {
    const balance = balanceOf(coin);
    const held = ledger.get(coin) ?? 0;
    const diff = clean(balance - held);
    if (Math.abs(diff) >= 1e-10) diffs.push({ coin, diff });
  }
  return diffs;
}
