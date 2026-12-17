import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { getErrorMessage } from '../useAsyncRequest';
import { PORTFOLIO_CHANGED_EVENT } from './usePersonalPortfolio';

/** Uma ação de uma ligação e o portefólio para onde vai (nulo = o da corretora). */
export interface Broker_Allocation_Asset {
  assetId: string;
  name: string;
  ticker: string | null;
  isin: string | null;
  transactions: number;
  quantity: number;
  // Linhas escolhidas à mão (não seguem a escolha do ativo)
  pinned: number;
  portfolioId: string | null;
}

/** O dinheiro de uma moeda de uma ligação. */
export interface Broker_Allocation_Currency {
  currencyId: string;
  shortCode: string;
  transactions: number;
  // O saldo de hoje (todas as transações, também as de antes do «ver a partir de»)
  balance: number;
  pinned: number;
  portfolioId: string | null;
}

export interface Broker_Allocations {
  // O «ver a partir de» da ligação: as transações contam-se desse dia
  fromDate: string | null;
  assets: Broker_Allocation_Asset[];
  currencies: Broker_Allocation_Currency[];
  portfolios: { id: string; name: string }[];
}

const changed = () => window.dispatchEvent(new Event(PORTFOLIO_CHANGED_EVENT));

export const brokerAllocationApi = {
  // Uma linha importada vai para um portefólio manual (fica escolhida à mão) ou volta às escolhas (nulo)
  moveTransaction: async (connectionId: string, transactionId: string, portfolioId: string | null) => {
    await http.patch(End_Points.Broker_Transaction_Endpoint(connectionId, transactionId), { portfolioId });
    changed();
  },
  // Corrige o valor (numa moeda à escolha) e as notas de uma linha importada; a sincronização deixa de lhe mexer
  editTransaction: async (transactionId: string, body: { amount?: number; currencyId?: string; notes?: string | null }) => {
    await http.patch(End_Points.Imported_Transaction_Endpoint(transactionId), body);
    changed();
  },
};

/** Para que portefólio vai cada ação e o dinheiro de cada moeda de uma ligação (só se pede quando `open`). */
export const useBrokerAllocations = (connectionId: string, open: boolean) => {
  const [data, setData] = useState<Broker_Allocations | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    http
      .get<Broker_Allocations>(End_Points.Broker_Allocations_Endpoint(connectionId))
      .then(({ data: view }) => {
        if (cancelled) return;
        setData(view);
        setError(null);
      })
      .catch((reason) => !cancelled && setError(getErrorMessage(reason)));
    return () => {
      cancelled = true;
    };
  }, [connectionId, open]);

  // A escolha muda logo no ecrã e volta atrás se o pedido falhar
  const save = useCallback(
    async (target: { assetId: string } | { currencyId: string }, portfolioId: string | null) => {
      const key = 'assetId' in target ? target.assetId : target.currencyId;
      const previous = data;
      setData((current) =>
        current && {
          ...current,
          assets: current.assets.map((item) => ('assetId' in target && item.assetId === key ? { ...item, portfolioId } : item)),
          currencies: current.currencies.map((item) =>
            'currencyId' in target && item.currencyId === key ? { ...item, portfolioId } : item,
          ),
        },
      );
      setBusy(key);
      setError(null);
      try {
        const { data: view } = await http.put<Broker_Allocations>(End_Points.Broker_Allocations_Endpoint(connectionId), {
          ...target,
          portfolioId,
        });
        setData(view);
        changed();
      } catch (reason) {
        setData(previous);
        setError(getErrorMessage(reason));
      } finally {
        setBusy(null);
      }
    },
    [connectionId, data],
  );

  return { data, error, busy, save };
};
