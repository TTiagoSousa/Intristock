import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { googleApi, type Google_Kind } from '../../../../Hooks/Companies/useGoogle';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';

/** «Ligar conta Google»: vai ao consentimento do Google, que volta pela página `/Google/callback`. */
const Google_Connect_Button = ({
  companyId,
  kind,
  variant,
}: {
  companyId: string;
  kind: Google_Kind;
  variant?: 'Ghost';
}) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [busy, setBusy] = useState(false);
  const connect = async () => {
    setBusy(true);
    try {
      const { url } = await googleApi.connect(companyId, kind);
      window.location.assign(url);
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
      setBusy(false);
    }
  };
  return (
    <Simple_Button
      text={t('connectedApps.google.connect')}
      onClick={() => void connect()}
      disabled={busy}
      variant={variant}
      auto
    />
  );
};

export default Google_Connect_Button;
