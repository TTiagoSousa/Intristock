import { useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useAsyncRequest } from '../useAsyncRequest';

// O que basta para escolher uma compra numa lista: nem o valor nem as linhas
// interessam a quem só quer dizer "este ativo veio daqui"
export interface CompanyPaymentOption {
  id: string;
  reference: string | null;
  paymentDate: string;
  paymentType: 'pay' | 'receive' | 'internal_transfer';
  supplier: { id: string; name: string } | null;
}

// Quantos de cada vez: os mais recentes e, ao escrever, os que batem com a
// pesquisa (no servidor: a referência, o fornecedor ou o membro), em vez de
// trazer os 100 mais recentes e esconder os mais antigos
const OPTIONS_PAGE = 30;
// O tempo entre a última letra e o pedido
const SEARCH_DEBOUNCE_MS = 250;

export const useCompanyPaymentOptions = (
  companyId: string | undefined,
  search = '',
  paymentType?: CompanyPaymentOption['paymentType'],
) => {
  const [payments, setPayments] = useState<CompanyPaymentOption[]>([]);
  const [total, setTotal] = useState(0);
  // Só a primeira leitura desliga o seletor (uma pesquisa não o fecha)
  const [loaded, setLoaded] = useState(false);
  const { runLatest } = useAsyncRequest();
  const query = search.trim();

  useEffect(() => {
    if (!companyId) return;
    const timer = setTimeout(
      async () => {
        const response = await runLatest((signal) =>
          http.get<{ items: CompanyPaymentOption[]; total: number }>(End_Points.Company_Payments_Endpoint(companyId), {
            params: { take: OPTIONS_PAGE, q: query || undefined, paymentType },
            signal,
          }),
        );
        if (!response) return;
        setPayments(response.data.items);
        setTotal(response.data.total);
        setLoaded(true);
      },
      query ? SEARCH_DEBOUNCE_MS : 0,
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, query, paymentType]);

  // Há mais do que os que vieram (escrever na pesquisa encontra-os)
  const hasMore = total > payments.length;

  return { payments, loading: !loaded, hasMore };
};
