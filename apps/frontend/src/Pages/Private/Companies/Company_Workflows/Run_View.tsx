import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useWorkflowRun } from '../../../../Hooks/Workflows/useWorkflowRun';
import type { Node_Type, Run_Step } from '../../../../Hooks/Workflows/workflowTypes';
import { localeOf } from '../../../../utils/locale';
import Run_Status_Pill from './Run_Status_Pill';
import Workflow_Canvas, { type Node_Status } from './Workflow_Canvas';
import * as Icon from '../../../../Imports/icons';
import { dateTimeText, durationText, typeKey } from './workflowFormat';

interface Run_View_Props {
  url: string;
  types: Node_Type[];
  onClose: () => void;
  // Correu outra vez: abre a nova
  onRetried: (runId: string) => void;
}

const json = (value: unknown) => (value === null || value === undefined ? '' : JSON.stringify(value, null, 2));

/**
 * Uma execução: o desenho com que correu, com o estado de cada passo e as ligações
 * por onde passou, e a lista dos passos com o que entrou, o que saiu e o erro. Enquanto
 * corre, atualiza-se sozinha. Quem pode corre-a outra vez ou cancela-a.
 */
const Run_View = ({ url, types, onClose, onRetried }: Run_View_Props) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const { setAlert } = useAlert();
  const { run, error, retry, cancel } = useWorkflowRun(url);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openStep, setOpenStep] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const typeMap = useMemo(() => new Map(types.map((type) => [type.type, type])), [types]);

  const statuses = useMemo(() => {
    const map: Record<string, Node_Status> = {};
    for (const step of run?.steps ?? []) map[step.nodeId] = step.status;
    for (const nodeId of run?.pending ?? []) if (!map[nodeId]) map[nodeId] = 'pending';
    return map;
  }, [run]);
  const walked = useMemo(() => Object.fromEntries((run?.steps ?? []).map((step) => [step.nodeId, step.port])), [run]);

  if (error && !run)
    return (
      <div className="Page_Card">
        <span className="Empty_Message">{error}</span>
      </div>
    );
  if (!run)
    return (
      <div className="Page_Card Workflow_Run_Loading">
        <span className="Empty_Message">{t('common.loading')}</span>
      </div>
    );

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
    } catch (reason) {
      setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });
    } finally {
      setBusy(false);
    }
  };

  const shownSteps: Run_Step[] = selectedId ? run.steps.filter((step) => step.nodeId === selectedId) : run.steps;

  return (
    <div className="Page_Card Workflow_Run_View">
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title Workflow_Run_Title">
            {t('workflows.runs.runTitle')}
            <Run_Status_Pill status={run.status} />
          </span>
          <span className="Card_Subtitle">
            <span className="Num">{dateTimeText(run.startedAt, locale)}</span>
            {run.finishedAt && (
              <>
                {' · '}
                <span className="Num">{durationText(run.startedAt, run.finishedAt, locale)}</span>
              </>
            )}
            {run.triggeredBy && ` · ${run.triggeredBy.fullName}`}
          </span>
        </div>
        <div className="Workflow_Run_Actions">
          {run.can.cancel && (
            <Simple_Button
              text={t('workflows.runs.cancel')}
              variant="Ghost"
              small
              auto
              disabled={busy}
              onClick={() => void act(cancel)}
            />
          )}
          {run.can.retry && (
            <Simple_Button
              text={t('workflows.runs.retry')}
              small
              auto
              disabled={busy}
              onClick={() => void act(async () => onRetried((await retry()).id))}
            />
          )}
          <button type="button" className="Icon_Button Tiny" onClick={onClose} aria-label={t('common.close')}>
            <Icon.Close />
          </button>
        </div>
      </div>
      {run.error && <div className="Workflow_Notice Danger">{run.error}</div>}

      <div className="Workflow_Run_Canvas">
        <Workflow_Canvas
          nodes={run.graph.nodes}
          edges={run.graph.edges}
          types={typeMap}
          readOnly
          selectedId={selectedId}
          onSelect={setSelectedId}
          statuses={statuses}
          walked={walked}
        />
      </div>

      <div className="Workflow_Steps">
        <span className="Workflow_Steps_Title">
          {selectedId
            ? t('workflows.runs.stepsOf', { name: run.graph.nodes.find((node) => node.id === selectedId)?.name ?? '' })
            : t('workflows.runs.allSteps')}
        </span>
        {shownSteps.length === 0 && <span className="Muted Workflow_Steps_Empty">{t('workflows.runs.noSteps')}</span>}
        {shownSteps.map((step) => {
          const open = openStep === step.id;
          return (
            <div key={step.id} className={`Workflow_Step Status_${step.status}`}>
              <button
                type="button"
                className="Workflow_Step_Head"
                aria-expanded={open}
                onClick={() => setOpenStep(open ? null : step.id)}
              >
                <span className="Workflow_Step_Dot" aria-hidden="true" />
                <span className="Workflow_Step_Name">{step.nodeName}</span>
                <span className="Muted">
                  {t(`workflows.nodes.${typeKey(step.nodeType)}.label`, { defaultValue: step.nodeType })}
                </span>
                {step.port && <span className="Pill">{t(`workflows.ports.${step.port}`)}</span>}
                <span className="Workflow_Step_Time Num">{durationText(step.startedAt, step.finishedAt, locale)}</span>
              </button>
              {step.error && <div className="Workflow_Step_Error">{step.error}</div>}
              {open && (
                <div className="Workflow_Step_Body">
                  <div>
                    <span className="Workflow_Step_Label">{t('workflows.runs.input')}</span>
                    <pre className="Workflow_Json">{json(step.input) || '—'}</pre>
                  </div>
                  <div>
                    <span className="Workflow_Step_Label">{t('workflows.runs.output')}</span>
                    <pre className="Workflow_Json">{json(step.output) || '—'}</pre>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {run.triggerData && (
          <details className="Workflow_Trigger_Data">
            <summary>{t('workflows.runs.triggerData')}</summary>
            <pre className="Workflow_Json">{json(run.triggerData)}</pre>
          </details>
        )}
      </div>
    </div>
  );
};

export default Run_View;
