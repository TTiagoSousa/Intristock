import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useAlert } from '../../Contexts/Alert_Context';
import { useAsyncRequest } from '../useAsyncRequest';

export type StockCostMethod = 'average' | 'fifo';

// O método em uso e o valor do stock de hoje pelos dois, com os itens que mais mudam
export interface StockCostMethodState {
  method: StockCostMethod;
  totalValueAverage: number;
  totalValueFifo: number;
  items: {
    itemId: string;
    itemName: string;
    stockUnit: string | null;
    quantity: number;
    averageValue: number;
    fifoValue: number;
  }[];
}

export const useStockCostMethod = (companyId: string | undefined) => {
  const [state, setState] = useState<StockCostMethodState | null>(null);
  const { loading, run } = useAsyncRequest(true);
  const { run: runSave } = useAsyncRequest();
  const { setAlert } = useAlert();
  const { t } = useTranslation();

  useEffect(() => {
    if (!companyId) return;
    void run(() => http.get<StockCostMethodState>(End_Points.Company_Stock_Cost_Method_Endpoint(companyId))).then(
      (response) => {
        if (response) setState(response.data);
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const save = async (method: StockCostMethod) => {
    if (!companyId) return false;
    const response = await runSave(() =>
      http.patch<StockCostMethodState>(End_Points.Company_Stock_Cost_Method_Endpoint(companyId), { method }),
    );
    if (response) {
      setState(response.data);
      setAlert({ open: true, message: t('production.costMethod.saved'), type: 'success' });
    }
    return Boolean(response);
  };

  return { state, loading, save };
};
