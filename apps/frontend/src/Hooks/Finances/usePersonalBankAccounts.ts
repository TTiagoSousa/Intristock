import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useAlert } from '../../Contexts/Alert_Context';
import { useAsyncRequest } from '../useAsyncRequest';
import type { CompanyBankAccount, UpdateBankAccountPayload } from '../Companies/useCompanyBankAccounts';
import type { CreateCompanyBankAccountPayload } from '../Companies/useCreateCompanyBankAccount';

// As contas da pessoa têm a mesma forma das da empresa (a mesma tabela, sem companyId)
export type PersonalBankAccount = CompanyBankAccount & { initialBalance: string | number };

export const usePersonalBankAccounts = () => {
  const [bankAccounts, setBankAccounts] = useState<PersonalBankAccount[]>([]);
  const { loading, runLatest } = useAsyncRequest(true);
  const { loading: saving, run: runSave } = useAsyncRequest();
  const { setAlert } = useAlert();
  const { t } = useTranslation();

  const refresh = async () => {
    const response = await runLatest((signal) => http.get(End_Points.Bank_Account_Endpoint(), { signal }));
    if (response) setBankAccounts(response.data);
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createBankAccount = async (payload: CreateCompanyBankAccountPayload) => {
    const body = Object.fromEntries(Object.entries(payload).filter(([, value]) => value !== '' && value !== undefined));
    const response = await runSave(() => http.post(End_Points.Bank_Account_Endpoint(), body));
    if (!response) return undefined;
    setAlert({ open: true, message: t('bankAccounts.created'), type: 'success' });
    await refresh();
    return response.data as { id: string };
  };

  const updateBankAccount = async (accountId: string, payload: UpdateBankAccountPayload) => {
    // O IBAN vazio segue: quer dizer «limpa»
    const body = Object.fromEntries(
      Object.entries(payload).filter(([key, value]) => key === 'iban' || (value !== '' && value !== undefined)),
    );
    const response = await runSave(() => http.patch(End_Points.Bank_Account_Item_Endpoint(accountId), body));
    if (!response) return false;
    setAlert({ open: true, message: t('bankAccounts.updated'), type: 'success' });
    await refresh();
    return true;
  };

  const deleteBankAccount = async (accountId: string) => {
    const response = await runSave(() => http.delete(End_Points.Bank_Account_Item_Endpoint(accountId)));
    if (!response) return false;
    setAlert({ open: true, message: t('bankAccounts.deleted'), type: 'success' });
    await refresh();
    return true;
  };

  return { bankAccounts, loading, saving, refresh, createBankAccount, updateBankAccount, deleteBankAccount };
};
