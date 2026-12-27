import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import http from '../../../Service/httpService';
import { useAlert } from '../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../Hooks/useAsyncRequest';
import Simple_Button from '../Simple_Button/Simple_Button';

interface Export_Csv_Button_Props {
  /** O endereço do `…/export.csv` */
  url: string;
  /** Os filtros da lista (os vazios não vão) */
  params?: object;
  /** O nome do ficheiro se o servidor não disser outro */
  fileName: string;
  disabled?: boolean;
}

const fileNameFrom = (header: string | undefined, fallback: string) => {
  const match = header?.match(/filename="?([^";]+)"?/i);
  return match?.[1] ?? fallback;
};

/**
 * «Exportar CSV»: pede o CSV com os filtros da lista (com o cookie, como os documentos) e o
 * browser grava-o. O erro vem num blob, por isso lê-se o texto dele para mostrar a mensagem.
 */
const Export_Csv_Button = ({ url, params, fileName, disabled }: Export_Csv_Button_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const clean = Object.fromEntries(
        Object.entries(params ?? {}).filter(([, value]) => value !== undefined && value !== null && value !== ''),
      );
      const response = await http.get(url, { params: clean, responseType: 'blob' });
      const href = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = href;
      link.download = fileNameFrom(response.headers['content-disposition'], `${fileName}.csv`);
      link.click();
      URL.revokeObjectURL(href);
    } catch (error) {
      let message = getErrorMessage(error);
      const response = (error as { response?: { status?: number; data?: unknown } }).response;
      if (response?.data instanceof Blob) {
        try {
          message = getErrorMessage({ response: { ...response, data: JSON.parse(await response.data.text()) } });
        } catch {
          // Não era JSON: fica a mensagem genérica
        }
      }
      setAlert({ open: true, message, type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Simple_Button
      text={t('exportCsv.button')}
      variant="Ghost"
      auto
      disabled={disabled || busy}
      onClick={download}
    />
  );
};

export default Export_Csv_Button;
