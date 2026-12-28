import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useWorkflowVersions } from '../../../../Hooks/Workflows/useWorkflowVersions';
import type { Node_Type, Workflow_Version } from '../../../../Hooks/Workflows/workflowTypes';
import * as Icon from '../../../../Imports/icons';
import { localeOf } from '../../../../utils/locale';
import Workflow_Canvas from './Workflow_Canvas';
import { dateTimeText } from './workflowFormat';

interface Workflow_Versions_Props {
  url: string;
  types: Node_Type[];
  canRestore: boolean;
  // Há mudanças por guardar no editor (voltar a uma versão deita-as fora)
  dirty: boolean;
  onRestore: (versionId: string) => Promise<unknown>;
  onClose: () => void;
}

/**
 * As versões guardadas (as 30 últimas), no painel à direita do quadro: cada uma com a
 * data, quem a guardou e os passos; vê-se o desenho dela e, com o papel de editor,
 * volta-se a ela (fica uma versão nova).
 */
const Workflow_Versions = ({ url, types, canRestore, dirty, onRestore, onClose }: Workflow_Versions_Props) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const { versions, loading, error, reload } = useWorkflowVersions(url);
  const [preview, setPreview] = useState<Workflow_Version | null>(null);
  const [confirming, setConfirming] = useState<Workflow_Version | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const typeMap = useMemo(() => new Map(types.map((type) => [type.type, type])), [types]);

  return (
    <aside className="Workflow_Drawer" role="dialog" aria-label={t('workflows.versions.title')}>
      <header className="Workflow_Drawer_Head">
        <span className="Workflow_Drawer_Title">{t('workflows.versions.title')}</span>
        <button type="button" className="Icon_Button Tiny" onClick={onClose} aria-label={t('common.close')}>
          <Icon.Close />
        </button>
      </header>
      <div className="Workflow_Drawer_Body">
        <p className="Dim Workflow_Drawer_Note">{t('workflows.versions.subtitle')}</p>
        {dirty && <div className="Workflow_Notice">{t('workflows.versions.dirty')}</div>}
        {(loading || error) && <span className="Muted">{error ?? t('common.loading')}</span>}
        {!loading && !error && versions.length === 0 && <span className="Muted">{t('workflows.versions.empty')}</span>}
        <ul className="Workflow_Versions_List">
          {versions.map((version, index) => (
            <li key={version.id} className="Workflow_Version_Item">
              <span className="Workflow_Version_Text">
                <span className="Workflow_Version_Date Num">{dateTimeText(version.createdAt, locale)}</span>
                <span className="Muted">
                  {version.createdBy?.fullName ?? t('workflows.versions.unknown')} ·{' '}
                  {t('workflows.versions.steps', { count: version.nodes.length })}
                </span>
              </span>
              <span className="Workflow_Version_Actions">
                <button type="button" className="Workflow_Link" onClick={() => setPreview(version)}>
                  {t('workflows.versions.view')}
                </button>
                {index === 0 ? (
                  <span className="Pill">{t('workflows.versions.current')}</span>
                ) : (
                  canRestore && (
                    <button type="button" className="Workflow_Link" onClick={() => setConfirming(version)}>
                      {t('workflows.versions.restore')}
                    </button>
                  )
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {preview && (
        <Popover_Shell onClose={() => setPreview(null)} className="Wide Workflow_Version_Popover">
          <div className="Popover_Header">
            <div className="Popover_Header_Text">
              <span className="Popover_Title">
                {preview.id === versions[0]?.id
                  ? t('workflows.versions.currentTitle')
                  : t('workflows.versions.pastTitle')}
              </span>
              <span className="Popover_Subtitle">
                {dateTimeText(preview.createdAt, locale)} ·{' '}
                {preview.createdBy?.fullName ?? t('workflows.versions.unknown')}
              </span>
            </div>
            <button
              type="button"
              className="Popover_Close"
              onClick={() => setPreview(null)}
              aria-label={t('common.close')}
            >
              ×
            </button>
          </div>
          <div className="Workflow_Version_Canvas">
            <Workflow_Canvas
              key={preview.id}
              nodes={preview.nodes}
              edges={preview.edges}
              types={typeMap}
              readOnly
              selectedId={null}
              onSelect={() => undefined}
              showMiniMap
            />
          </div>
          {canRestore && preview.id !== versions[0]?.id && (
            <div className="Popover_Footer">
              <div className="Form_Action">
                <Simple_Button text={t('common.close')} variant="Ghost" onClick={() => setPreview(null)} />
              </div>
              <div className="Form_Action">
                <Simple_Button
                  text={t('workflows.versions.restore')}
                  onClick={() => {
                    setConfirming(preview);
                    setPreview(null);
                  }}
                />
              </div>
            </div>
          )}
        </Popover_Shell>
      )}

      {confirming && (
        <Confirm_Popover
          title={t('workflows.versions.restoreTitle')}
          message={t('workflows.versions.restoreConfirm', { date: dateTimeText(confirming.createdAt, locale) })}
          confirmText={t('workflows.versions.restore')}
          danger={dirty}
          error={restoreError}
          onClose={() => {
            setConfirming(null);
            setRestoreError(null);
          }}
          onConfirm={async () => {
            try {
              await onRestore(confirming.id);
              setConfirming(null);
              await reload();
            } catch (reason) {
              setRestoreError(getErrorMessage(reason));
            }
          }}
        />
      )}
    </aside>
  );
};

export default Workflow_Versions;
