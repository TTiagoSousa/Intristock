// As linhas da posição (a quantidade do ativo); as outras são do dinheiro (a perna de uma compra, um dividendo, um
// depósito, juros, comissões)
const POSITION_KINDS = new Set(['buy', 'sell', 'adjust']);

export type AllocationRow = {
  assetId: string;
  currencyId: string;
  kind: string;
  allocationPinned: boolean;
  portfolioId: string;
  asset: { subClass: string };
};

export type AllocationChoices = {
  // Ativo → portefólio (as ações)
  assets: Map<string, string>;
  // Moeda → portefólio (o dinheiro)
  currencies: Map<string, string>;
};

export const isPositionRow = (row: Pick<AllocationRow, 'kind'>) => POSITION_KINDS.has(row.kind);

/**
 * Para que portefólio vai uma linha importada, por ordem:
 * 1. escolhida à mão nesta linha: fica onde está;
 * 2. o ativo dela (uma ação) tem portefólio: as compras, as vendas, a perna de dinheiro e os dividendos vão todos;
 * 3. é do dinheiro e a moeda tem portefólio;
 * 4. senão, o da corretora (`fallback`: o «Investimentos» na posição, o «Juros <moeda>» no dinheiro).
 */
export function allocationTarget(
  row: AllocationRow,
  choices: AllocationChoices,
  fallback: (row: AllocationRow) => string,
): string {
  if (row.allocationPinned) return row.portfolioId;
  const byAsset = row.asset.subClass !== 'cash' ? choices.assets.get(row.assetId) : undefined;
  if (byAsset) return byAsset;
  const byCurrency = !isPositionRow(row) ? choices.currencies.get(row.currencyId) : undefined;
  return byCurrency ?? fallback(row);
}

/**
 * As linhas que andam juntas: a compra (`order:1`) e a perna de dinheiro dela (`order:1:cash`); na Bybit, as
 * pernas de um negócio (`trade:1`, `trade:1:quote`, `trade:1:fee`), o levantamento e a comissão dele e, na conta
 * unificada, as pernas de um negócio do spot no livro (`ledger:<…>_<negócio>_<perna>`, como o `ledgerTradeKey`).
 */
export const pairKey = (externalId: string, externalType?: string | null) => {
  if (/^(order|trade|withdrawal|convert):/.test(externalId)) return externalId.replace(/:(cash|quote|fee)$/, '');
  if (externalId.startsWith('ledger:') && externalType === 'TRADE') return externalId.replace(/_[^_]*$/, '');
  return externalId;
};
