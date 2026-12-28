import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useWorkflowRun } from '../../../../Hooks/Workflows/useWorkflowRun';
import type { Node_Type } from '../../../../Hooks/Workflows/workflowTypes';
import { localeOf } from '../../../../utils/locale';
import Run_Status_Pill from './Run_Status_Pill';
import Workflow_Canvas, { type Node_Status } from './Workflow_Canvas';
import Node_Icon from './Node_Icon';
import * as Icon from '../../../../Imports/icons';
import { dateTimeText, durationText, typeKey } from './workflowFormat';

interface Run_View_Props {
  url: string;
  types: Node_Type[];
  onClose: () => void;
  // Correu outra vez: abre a nova
  onRetried: (runId: string) => void;
  // «Simular com estes dados»: volta ao editor e simula com os dados do gatilho
  onUseData?: (data: Record<string, unknown>) => void;
}

const json = (value: unknown) => (value === null || value === undefined ? '' : JSON.stringify(value, null, 2));

/**
 * Uma execução, como no MyHomeLab: em cima o estado, quando começou, quanto demorou,
 * o que a disparou e as ações (correr outra vez, cancelar, simular com os mesmos
 * dados); ao centro o desenho com que correu, com o estado de cada passo e as ligações
 * por onde passou; em baixo a linha do tempo dos passos e, à direita, o passo escolhido
 * — o que entrou, o que saiu, o erro, a espera. Enquanto corre, atualiza-se sozinha.
 */
const Run_View = ({ url, types, onClose, onRetried, onUseData }: Run_View_Props) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const { setAlert } = useAlert();
  const { run, error, retry, rerun, resume, cancel } = useWorkflowRun(url);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const typeMap = useMemo(() => new Map(types.map((type) => [type.type, type])), [types]);

  const statuses = useMemo(() => {
    const map: Record<string, Node_Status> = {};
    for (const step of run?.steps ?? []) map[step.nodeId] = step.status;
    for (const nodeId of run?.pending ?? []) if (!map[nodeId]) map[nodeId] = 'pending';
    return map;
  }, [run]);
  const walked = useMemo(
    () =>
      Object.fromEntries(
        (run?.steps ?? []).filter((step) => step.port).map((step) => [step.nodeId, step.port as string]),
      ),
    [run],
  );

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

  // O passo à direita: o escolhido (no quadro ou na linha do tempo), senão o último
  const step =
    (selectedId ? [...run.steps].reverse().find((item) => item.nodeId === selectedId) : undefined) ??
    run.steps.find((item) => item.status === 'failed') ??
    run.steps[run.steps.length - 1];
  const waiting = run.steps.find((item) => item.status === 'waiting');
  const triggerName = run.triggeredBy
    ? t(`workflows.runTrigger.${run.trigger}By`, { name: run.triggeredBy.fullName, defaultValue: run.trigger })
    : t(`workflows.runTrigger.${run.trigger}`, { defaultValue: run.trigger });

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
            {` · ${triggerName}`}
          </span>
        </div>
        <div className="Workflow_Run_Actions">
          {onUseData && run.triggerData && (
            <Simple_Button
              text={t('workflows.runs.useData')}
              variant="Ghost"
              small
              auto
              onClick={() => onUseData(run.triggerData ?? {})}
            />
          )}
          {run.can.resume && (
            <Simple_Button
              text={t('workflows.runs.resume')}
              small
              auto
              disabled={busy}
              onClick={() => void act(resume)}
            />
          )}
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
          {run.can.rerun && (
            <Simple_Button
              text={t('workflows.runs.rerun')}
              variant="Ghost"
              small
              auto
              disabled={busy}
              onClick={() => void act(async () => onRetried((await rerun()).id))}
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
      {waiting && (
        <div className="Workflow_Notice Info">
          {waiting.waitUntil
            ? t('workflows.runs.waitingUntil', {
                name: waiting.nodeName,
                date: dateTimeText(waiting.waitUntil, locale),
              })
            : t('workflows.runs.waiting', { name: waiting.nodeName })}
        </div>
      )}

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
          showMiniMap
        />
      </div>

      <div className="Workflow_Run_Panes">
        <section className="Workflow_Run_Timeline" aria-label={t('workflows.runs.allSteps')}>
          <span className="Workflow_Steps_Title">{t('workflows.runs.allSteps')}</span>
          {run.steps.length === 0 && <span className="Muted Workflow_Steps_Empty">{t('workflows.runs.noSteps')}</span>}
          <ol>
            {run.steps.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`Workflow_Timeline_Item Status_${item.status}${item.id === step?.id ? ' Selected' : ''}`}
                  onClick={() => setSelectedId(item.nodeId)}
                >
                  <span className="Workflow_Step_Dot" aria-hidden="true" />
                  <Node_Icon type={item.nodeType} definition={typeMap.get(item.nodeType)} />
                  <span className="Workflow_Step_Name">{item.nodeName}</span>
                  {item.port && item.port !== 'out' && (
                    <span className="Pill">{t(`workflows.ports.${item.port}`, { defaultValue: item.port })}</span>
                  )}
                  <span className="Workflow_Step_Time Num">
                    {durationText(item.startedAt, item.finishedAt, locale) || '—'}
                  </span>
                </button>
              </li>
            ))}
            {run.pending
              .filter((nodeId) => !run.steps.some((item) => item.nodeId === nodeId))
              .map((nodeId) => {
                const node = run.graph.nodes.find((item) => item.id === nodeId);
                return (
                  <li key={`pending:${nodeId}`}>
                    <span className="Workflow_Timeline_Item Status_pending">
                      <span className="Workflow_Step_Dot" aria-hidden="true" />
                      <span className="Workflow_Step_Name">{node?.name ?? nodeId}</span>
                      <span className="Muted">{t('workflows.stepStatus.pending')}</span>
                    </span>
                  </li>
                );
              })}
          </ol>
          {run.triggerData && (
            <details className="Workflow_Trigger_Data">
              <summary>{t('workflows.runs.triggerData')}</summary>
              <pre className="Workflow_Json">{json(run.triggerData)}</pre>
            </details>
          )}
        </section>

        <section className="Workflow_Run_Inspector" aria-live="polite">
          {step ? (
            <>
              <div className="Workflow_Run_Inspector_Head">
                <Node_Icon type={step.nodeType} definition={typeMap.get(step.nodeType)} />
                <span className="Workflow_Step_Name">{step.nodeName}</span>
                <span className="Muted">
                  {t(`workflows.nodes.${typeKey(step.nodeType)}.title`, { defaultValue: step.nodeType })}
                </span>
                <span className={`Workflow_Step_Badge Status_${step.status}`}>
                  {t(`workflows.stepStatus.${step.status}`)}
                </span>
              </div>
              <span className="Dim Num">
                {dateTimeText(step.startedAt, locale)}
                {step.finishedAt && ` · ${durationText(step.startedAt, step.finishedAt, locale)}`}
              </span>
              {step.waitUntil && step.status === 'waiting' && (
                <span className="Muted">
                  {t('workflows.runs.waitingUntil', {
                    name: step.nodeName,
                    date: dateTimeText(step.waitUntil, locale),
                  })}
                </span>
              )}
              {step.error && <div className="Workflow_Step_Error">{step.error}</div>}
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
            </>
          ) : (
            <span className="Muted">{t('workflows.runs.pickStep')}</span>
          )}
        </section>
      </div>
    </div>
  );
};

export default Run_View;
