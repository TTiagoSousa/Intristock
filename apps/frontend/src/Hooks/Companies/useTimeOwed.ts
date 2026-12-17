import { useEffect, useState } from 'react';
import { fetchAllTimeEntries, type Time_Entry } from './useTimeTracking';

export interface Time_Owed {
  seconds: number;
  amount: number;
}

type Owed_Query = {
  // `client`: o que o cliente ainda não pagou à empresa; `person`: o que a empresa ainda não pagou à pessoa
  side: 'client' | 'person';
  clientId?: string;
  personId?: string;
  from: string;
  to: string;
};

// Como o `entryValue` do backend: exato (o `unpaidAmount` da lista vem arredondado a cada registo)
const clientOwed = (entry: Time_Entry) => {
  const seconds = entry.rate > 0 ? Math.max(entry.seconds - entry.paidSeconds, 0) : 0;
  return { seconds, amount: (seconds / 3600) * entry.rate };
};

// Como o `entryPayValue` do backend: os segundos por pagar à pessoa ao preço dela
const personOwed = (entry: Time_Entry) => {
  const seconds = entry.seconds - Math.min(entry.payoutSeconds, entry.seconds);
  return { seconds, amount: (seconds / 3600) * entry.payRate };
};

/**
 * O que falta pagar num período (os registos dos filtros, todas as páginas), para a janela do
 * «Recebido» e do «Pagar» o mostrar e avisar quando o valor escrito é outro. `null` enquanto lê
 * ou sem período; o total arredonda-se ao cêntimo, como o backend.
 */
export function useTimeOwed(companyId: string, query: Owed_Query | null) {
  // O resultado fica com a consulta de que é: ao mudar o período, o de antes deixa de valer
  const [result, setResult] = useState<{ key: string; owed: Time_Owed | null } | null>(null);
  const key = query ? JSON.stringify(query) : '';

  useEffect(() => {
    if (!query || !query.from || !query.to || query.from > query.to) return;
    if (query.side === 'person' ? !query.personId : !query.clientId) return;
    let cancelled = false;
    fetchAllTimeEntries(companyId, {
      from: query.from,
      to: query.to,
      clientId: query.clientId,
      personId: query.personId,
    })
      .then((entries) => {
        if (cancelled) return;
        const owedOf = query.side === 'person' ? personOwed : clientOwed;
        const total = entries.reduce(
          (sum, entry) => {
            const row = owedOf(entry);
            return { seconds: sum.seconds + row.seconds, amount: sum.amount + row.amount };
          },
          { seconds: 0, amount: 0 },
        );
        setResult({ key, owed: { seconds: total.seconds, amount: Math.round(total.amount * 100) / 100 } });
      })
      .catch(() => {
        // Sem o valor em falta a janela grava na mesma (só não mostra nem avisa)
        if (!cancelled) setResult({ key, owed: null });
      });
    return () => {
      cancelled = true;
    };
    // A consulta vai na chave (um objeto novo a cada desenho)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, key]);

  return result?.key === key ? result.owed : null;
}
