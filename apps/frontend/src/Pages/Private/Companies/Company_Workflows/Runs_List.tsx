import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Pagination from '../../../../Components/Pagination/Global_Pagination/Global_Pagination';
import { useWorkflowRuns } from '../../../../Hooks/Workflows/useWorkflowRuns';
import { RUN_STATUSES, type Run_Summary } from '../../../../Hooks/Workflows/workflowTypes';
import { activateOnKey } from '../../../../utils/rowKeyboard';
import { localeOf } from '../../../../utils/locale';
import Run_Status_Pill from './Run_Status_Pill';
import { dateTimeText, durationText } from './workflowFormat';

interface Runs_List_Props {
  url: string;
  // Na página da empresa: a coluna do workflow e o filtro por workflow
  showWorkflow?: boolean;
  workflows?: { id: string; name: string }[];
  selectedId?: string | null;
  // Na página do workflow: a lista estreita ao lado da execução aberta
  compact?: boolean;
  onOpen: (run: Run_Summary) => void;
  // A primeira da lista, quando chega (para abrir a mais recente sozinha)
  onFirst?: (run: Run_Summary) => void;
}

/** As execuções, das mais recentes para trás: o estado, o que as disparou, quem, quando e quanto demoraram. */
const Runs_List = ({
  url,
  showWorkflow = false,
  workflows = [],
  selectedId,
  compact = false,
  onOpen,
  onFirst,
}: Runs_List_Props) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [workflowId, setWorkflowId] = useState('');
  const { runs, total, take, loading, error } = useWorkflowRuns(url, page, status, workflowId);

  const first = runs[0];
  useEffect(() => {
    if (first && onFirst) onFirst(first);
    // Só quando muda a primeira (não a cada render)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first?.id]);

  const triggerText = (run: Run_Summary) => {
    if (run.subject) return `${run.subject.number ? `#${run.subject.number} ` : ''}${run.subject.title}`;
    if (run.triggeredBy) return t(`workflows.runTrigger.${run.trigger}By`, { name: run.triggeredBy.fullName });
    return t(`workflows.runTrigger.${run.trigger}`);
  };

  return (
    <div className={`Page_Card Workflow_Runs${compact ? ' Compact' : ''}`}>
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title">{t('workflows.runs.title')}</span>
          <span className="Card_Subtitle">{loading ? '\u00a0' : t('workflows.runs.count', { count: total })}</span>
        </div>
      </div>

      <div className="Card_Filters">
        {showWorkflow && !compact && (
          <div className="Card_Filter">
            <label className="Eyebrow" htmlFor="workflow-runs-filter-workflow">
              {t('workflows.filters.workflow')}
            </label>
            <Global_Dropdown
              id="workflow-runs-filter-workflow"
              value={workflowId}
              onChange={(value) => {
                setWorkflowId(String(value));
                setPage(1);
              }}
              options={[
                { value: '', label: t('workflows.filters.allWorkflows') },
                ...workflows.map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
          </div>
        )}
        <div className="Card_Filter">
          <label className="Eyebrow" htmlFor="workflow-runs-filter-status">
            {t('workflows.filters.status')}
          </label>
          <Global_Dropdown
            id="workflow-runs-filter-status"
            value={status}
            onChange={(value) => {
              setStatus(String(value));
              setPage(1);
            }}
            options={[
              { value: '', label: t('workflows.filters.allStatuses') },
              ...RUN_STATUSES.map((item) => ({ value: item, label: t(`workflows.runStatus.${item}`) })),
            ]}
          />
        </div>
      </div>

      {loading ? (
        <span className="Empty_Message">{t('common.loading')}</span>
      ) : error ? (
        <span className="Empty_Message">{error}</span>
      ) : runs.length === 0 ? (
        <div className="Card_Body">
          <div className="Empty_State">
            <span className="Empty_State_Title">{t('workflows.runs.emptyTitle')}</span>
            <span className="Empty_State_Text">{t('workflows.runs.emptyText')}</span>
          </div>
        </div>
      ) : compact ? (
        <ul className="Workflow_Runs_Compact">
          {runs.map((run) => (
            <li key={run.id}>
              <button
                type="button"
                className={`Workflow_Runs_Compact_Item${run.id === selectedId ? ' Selected' : ''}`}
                aria-current={run.id === selectedId || undefined}
                onClick={() => onOpen(run)}
              >
                <span className="Workflow_Runs_Compact_Top">
                  <Run_Status_Pill status={run.status} />
                  <span className="Num Muted">{durationText(run.startedAt, run.finishedAt, locale) || '—'}</span>
                </span>
                <span className="Workflow_Run_Subject">{triggerText(run)}</span>
                <span className="Num Dim">{dateTimeText(run.startedAt, locale)}</span>
                {run.error && <span className="Workflow_Run_Error">{run.error}</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="Page_Table_Scroll">
          <table className="Page_Table">
            <thead>
              <tr>
                <th>{t('workflows.runs.status')}</th>
                {showWorkflow && <th>{t('workflows.runs.workflow')}</th>}
                <th>{t('workflows.runs.trigger')}</th>
                <th>{t('workflows.runs.started')}</th>
                <th className="Right">{t('workflows.runs.duration')}</th>
                <th className="Right">{t('workflows.runs.steps')}</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr
                  key={run.id}
                  className={`Clickable${run.id === selectedId ? ' Selected' : ''}`}
                  tabIndex={0}
                  onKeyDown={activateOnKey}
                  onClick={() => onOpen(run)}
                >
                  <td>
                    <Run_Status_Pill status={run.status} />
                  </td>
                  {showWorkflow && <td>{run.workflow.name}</td>}
                  <td>
                    <div className="Workflow_Run_Subject">{triggerText(run)}</div>
                    {run.error && <div className="Workflow_Run_Error">{run.error}</div>}
                  </td>
                  <td className="Numeric Left">{dateTimeText(run.startedAt, locale)}</td>
                  <td className="Numeric">{durationText(run.startedAt, run.finishedAt, locale) || '—'}</td>
                  <td className="Numeric">{run.steps}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Global_Pagination
        page={page}
        totalPages={Math.ceil(total / take)}
        onPageChange={setPage}
        totalItems={total}
        pageSize={take}
      />
    </div>
  );
};

export default Runs_List;
