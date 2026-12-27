import { useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { getErrorMessage } from '../useAsyncRequest';

// Um mês do grupo, na moeda da mãe (`net` = receive − pay)
export interface Group_Month {
  month: string;
  receive: number;
  pay: number;
  net: number;
}

export interface Group_Totals {
  receive: number;
  pay: number;
  net: number;
}

export interface Group_Company {
  id: string;
  name: string;
  slug: string;
  isParent: boolean;
  // A moeda em que a empresa fecha (os valores já vêm na da mãe)
  currency: { id: string; shortCode: string };
  months: Group_Month[];
  totals: Group_Totals;
  // Os pagamentos a outras empresas do grupo, que não contam (reconhecidos pelo nome)
  excluded: { count: number; receive: number; pay: number };
}

export interface Company_Group_Summary {
  currency: { id: string; shortCode: string; symbol: string };
  months: Group_Month[];
  totals: Group_Totals;
  companies: Group_Company[];
  // As filiais que não se veem por falta de permissão
  hiddenCount: number;
  // Os dias convertidos pela cotação de referência
  estimatedRates: number;
}

/** As contas consolidadas de uma empresa-mãe (`GET /company/:id/group`). */
export const useCompanyGroup = (companyId: string | undefined, months: number) => {
  const [data, setData] = useState<Company_Group_Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;
    http
      .get<Company_Group_Summary>(End_Points.Company_Group_Endpoint(companyId), { params: { months } })
      .then((response) => {
        if (cancelled) return;
        setData(response.data);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, months]);

  return { data, error };
};
