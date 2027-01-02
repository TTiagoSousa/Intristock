// O nome do tipo de uma transação: as duas pontas de uma transferência entre portefólios têm o delas
export const CASH_TRANSFER = 'cash_transfer';

export const kindLabelKey = (tx: { kind: string; externalType?: string | null }) =>
  tx.externalType === CASH_TRANSFER && (tx.kind === 'transfer_in' || tx.kind === 'transfer_out')
    ? `portfolio.kind_cash_${tx.kind}`
    : `portfolio.kind_${tx.kind}`;
