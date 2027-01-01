import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { googleApi } from '../../../../Hooks/Companies/useGoogle';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';

/** «Executar no Inbox» e «Executar em todo o email»: uma volta das regras agora, em cada conta escolhida. */
const Gmail_Run_Buttons = ({
  companyId,
  connectionIds,
  onDone,
}: {
  companyId: string;
  connectionIds: string[];
  onDone: () => void;
}) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [running, setRunning] = useState<'inbox' | 'all' | null>(null);
  const run = async (scope: 'inbox' | 'all') => {
    setRunning(scope);
    try {
      let matched = 0;
      let modified = 0;
      let failed = 0;
      for (const id of connectionIds) {
        const result = await googleApi.runRules(companyId, id, scope);
        matched += result.messagesMatched;
        modified += result.messagesModified;
        failed += result.perRule.filter((rule) => rule.error).length;
      }
      setAlert({
        open: true,
        message: t(failed ? 'connectedApps.gmail.ranWithErrors' : 'connectedApps.gmail.ran', {
          matched,
          modified,
          failed,
        }),
        type: failed ? 'warning' : 'success',
      });
      onDone();
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
    } finally {
      setRunning(null);
    }
  };
  const disabled = running !== null || connectionIds.length === 0;
  return (
    <>
      <Simple_Button
        text={running === 'inbox' ? t('connectedApps.gmail.running') : t('connectedApps.gmail.runInbox')}
        onClick={() => void run('inbox')}
        disabled={disabled}
        variant="Ghost"
        auto
      />
      <Simple_Button
        text={running === 'all' ? t('connectedApps.gmail.running') : t('connectedApps.gmail.runAll')}
        onClick={() => void run('all')}
        disabled={disabled}
        variant="Ghost"
        auto
      />
    </>
  );
};

export default Gmail_Run_Buttons;
