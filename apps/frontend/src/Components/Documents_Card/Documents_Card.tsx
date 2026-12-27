import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useCompanyDocuments,
  type Company_Document_Entity,
  type CompanyDocument,
} from '../../Hooks/Companies/useCompanyDocuments';
import Simple_Button from '../Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../Confirm_Popover/Confirm_Popover';
import * as Icon from '../../Imports/icons';
import { localeOf } from '../../utils/locale';
import './Documents_Card.scss';

interface Documents_Card_Props {
  companyId: string;
  entityType: Company_Document_Entity;
  entityId: string;
  // O que o cargo deixa (a área do registo: `suppliers.edit`, `assets.delete`…)
  canEdit?: boolean;
  canDelete?: boolean;
  // Sem o cartão à volta (dentro de um popover ou de um cartão que já existe)
  bare?: boolean;
  // Uma classe a mais na casca (as definições usam a .Settings_Block)
  className?: string;
}

// KB até 1 MB, depois MB
const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

/**
 * Os documentos soltos de um registo da empresa (os da empresa, de um fornecedor, de um ativo, de
 * um item ou de uma fatura): a lista, anexar, descarregar e eliminar (com a pergunta antes).
 */
const Documents_Card = ({ companyId, entityType, entityId, canEdit = false, canDelete = false, bare = false, className }: Documents_Card_Props) => {
  const { t, i18n } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [documentToDelete, setDocumentToDelete] = useState<CompanyDocument | null>(null);
  const { documents, loading, uploading, uploadDocument, deleteDocument, downloadDocument } =
    useCompanyDocuments(companyId, entityType, entityId);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    // Um a um, para uma falha a meio não levar as outras atrás
    for (const file of Array.from(files)) await uploadDocument(file);
    // Sem isto, escolher o mesmo ficheiro outra vez não dispara o onChange
    if (inputRef.current) inputRef.current.value = '';
  };

  const body = (
    <div className="Documents_Card_Body">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        className="Documents_Card_Input"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {loading ? (
        <span className="Documents_Card_Empty">{t('common.loading')}</span>
      ) : documents.length === 0 ? (
        <span className="Documents_Card_Empty">{t('documents.emptyGeneric')}</span>
      ) : (
        <div className="Documents_Card_List">
          {documents.map((document) => (
            <div className="Documents_Card_Row" key={document.id}>
              <div className="Documents_Card_Info">
                <span className="Documents_Card_Name">{document.fileName}</span>
                <span className="Documents_Card_Meta">
                  {formatSize(document.size)} · {new Date(document.createdAt).toLocaleDateString(localeOf(i18n.language))}
                  {document.uploadedBy ? ` · ${document.uploadedBy.fullName}` : ''}
                </span>
              </div>
              <div className="Documents_Card_Actions">
                <button
                  type="button"
                  className="Documents_Card_Action"
                  onClick={() => downloadDocument(document)}
                  title={t('documents.download')}
                  aria-label={t('documents.download')}
                >
                  <Icon.Download />
                </button>
                {canDelete && (
                  <button
                    type="button"
                    className="Documents_Card_Action Danger"
                    onClick={() => setDocumentToDelete(document)}
                    title={t('common.delete')}
                    aria-label={t('common.delete')}
                  >
                    <Icon.Trash />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {documentToDelete && (
        <Confirm_Popover
          title={t('documents.deleteTitle')}
          message={t('documents.deleteConfirm', { name: documentToDelete.fileName })}
          confirmText={t('common.delete')}
          onClose={() => setDocumentToDelete(null)}
          onConfirm={async () => {
            if (await deleteDocument(documentToDelete.id)) setDocumentToDelete(null);
          }}
        />
      )}
    </div>
  );

  const action = canEdit && (
    <Simple_Button
      text={uploading ? t('documents.uploading') : t('documents.add')}
      onClick={() => inputRef.current?.click()}
      disabled={uploading}
      variant="Ghost"
      small
      auto
    />
  );

  if (bare) {
    return (
      <div className="Documents_Card Bare">
        <div className="Documents_Card_Bare_Header">
          <span className="Documents_Card_Bare_Title">{t('documents.title')}</span>
          {action}
        </div>
        {body}
      </div>
    );
  }

  return (
    <section className={`Card Documents_Card${className ? ` ${className}` : ''}`}>
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title">{t('documents.title')}</span>
          <span className="Card_Subtitle">{t('documents.subtitle')}</span>
        </div>
        {action && <div className="Documents_Card_Header_Action">{action}</div>}
      </div>
      <div className="Card_Body">{body}</div>
    </section>
  );
};

export default Documents_Card;
