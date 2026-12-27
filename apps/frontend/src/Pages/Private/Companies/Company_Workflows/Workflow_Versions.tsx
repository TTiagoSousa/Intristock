import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useWorkflowVersions } from '../../../../Hooks/Workflows/useWorkflowVersions';
import type { Node_Type, Workflow_Version } from '../../../../Hooks/Workflows/workflowTypes';
import { localeOf } from '../../../../utils/locale';
import Workflow_Canvas from './Workflow_Canvas';
import { dateTimeText } from './workflowFormat';

interface Workflow_Versions_Props {
  url: string;
  types: Node_Type[];
  canRestore: boolean;
  onRestore: (versionId: string) => Promise<unknown>;
}

/** As versões guardadas (as 30 últimas): escolhe-se uma para ver o desenho e, com o papel de editor, voltar a ela. */
const Workflow_Versions = ({ url, types, canRestore, onRestore }: Workflow_Versions_Props) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const { versions, loading, error, reload } = useWorkflowVersions(url);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Workflow_Version | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const typeMap = useMemo(() => new Map(types.map((type) => [type.type, type])), [types]);

  const selected = versions.find((version) => version.id === selectedId) ?? versions[0];

  if (loading || error)
    return (
      <div className="Page_Card">
        <span className="Empty_Message">{error ?? t('common.loading')}</span>
      </div>
    );

  return (
    <div className="Workflow_Versions">
      <div className="Page_Card Workflow_Versions_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('workflows.versions.title')}</span>
            <span className="Card_Subtitle">{t('workflows.versions.subtitle')}</span>
          </div>
        </div>
        <div className="Workflow_Versions_List">
          {versions.map((version, index) => (
            <button
              key={version.id}
              type="button"
              className={`Workflow_Version_Item${version.id === selected?.id ? ' Active' : ''}`}
              onClick={() => setSelectedId(version.id)}
            >
              <span className="Workflow_Version_Date Num">{dateTimeText(version.createdAt, locale)}</span>
              <span className="Muted">
                {version.createdBy?.fullName ?? t('workflows.versions.unknown')}
                {index === 0 && ` · ${t('workflows.versions.current')}`}
              </span>
              <span className="Dim">{t('workflows.versions.steps', { count: version.nodes.length })}</span>
            </button>
          ))}
        </div>
      </div>

      {selected && (
        <div className="Page_Card Workflow_Version_Preview">
          <div className="Card_Header">
            <div className="Card_Header_Text">
              <span className="Card_Title">
                {selected.id === versions[0]?.id
                  ? t('workflows.versions.currentTitle')
                  : t('workflows.versions.pastTitle')}
              </span>
              <span className="Card_Subtitle">
                <span className="Num">{dateTimeText(selected.createdAt, locale)}</span>
                {' · '}
                {selected.createdBy?.fullName ?? t('workflows.versions.unknown')}
              </span>
            </div>
            {canRestore && selected.id !== versions[0]?.id && (
              <div className="Card_Header_Action Workflow_Header_Action">
                <Simple_Button
                  text={t('workflows.versions.restore')}
                  small
                  auto
                  onClick={() => setConfirming(selected)}
                />
              </div>
            )}
          </div>
          <div className="Workflow_Run_Canvas">
            <Workflow_Canvas
              key={selected.id}
              nodes={selected.nodes}
              edges={selected.edges}
              types={typeMap}
              readOnly
              selectedId={null}
              onSelect={() => undefined}
            />
          </div>
        </div>
      )}

      {confirming && (
        <Confirm_Popover
          title={t('workflows.versions.restoreTitle')}
          message={t('workflows.versions.restoreConfirm', { date: dateTimeText(confirming.createdAt, locale) })}
          confirmText={t('workflows.versions.restore')}
          danger={false}
          error={restoreError}
          onClose={() => {
            setConfirming(null);
            setRestoreError(null);
          }}
          onConfirm={async () => {
            try {
              await onRestore(confirming.id);
              setConfirming(null);
              setSelectedId(null);
              await reload();
            } catch (reason) {
              setRestoreError(getErrorMessage(reason));
            }
          }}
        />
      )}
    </div>
  );
};

export default Workflow_Versions;
