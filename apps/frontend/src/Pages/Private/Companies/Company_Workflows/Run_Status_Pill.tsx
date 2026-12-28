import { useTranslation } from 'react-i18next';
import type { Run_Status } from '../../../../Hooks/Workflows/workflowTypes';

const TONE: Record<Run_Status, string> = {
  queued: '',
  running: 'Info',
  waiting: 'Info',
  succeeded: 'Ok',
  failed: 'Bad',
  cancelled: 'Warn',
};

/** O estado de uma execução, na cor dele. */
const Run_Status_Pill = ({ status }: { status: Run_Status }) => {
  const { t } = useTranslation();
  return (
    <span className={`Pill Run_Status ${TONE[status]}`}>
      <span className="Dot" />
      {t(`workflows.runStatus.${status}`)}
    </span>
  );
};

export default Run_Status_Pill;
