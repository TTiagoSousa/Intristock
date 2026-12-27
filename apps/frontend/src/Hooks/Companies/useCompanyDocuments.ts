import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useAlert } from '../../Contexts/Alert_Context';
import { getErrorMessage } from '../useAsyncRequest';

// A que se prende um documento solto da empresa (`GET /company/:id/documents`)
export type Company_Document_Entity = 'company' | 'supplier' | 'asset' | 'item' | 'invoice';

export interface CompanyDocument {
  id: string;
  entityType: Company_Document_Entity;
  entityId: string;
  fileName: string;
  mimeType: string;
  // Bytes
  size: number;
  createdAt: string;
  uploadedBy: { id: string; fullName: string } | null;
}

/** Os documentos de um registo da empresa (um fornecedor, um ativo, um item, uma fatura ou a própria empresa). */
export const useCompanyDocuments = (
  companyId: string | undefined,
  entityType: Company_Document_Entity,
  entityId: string | undefined,
) => {
  const [documents, setDocuments] = useState<CompanyDocument[]>([]);
  // Separado do loading da lista: o upload não faz a lista desaparecer
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  // Cada pedido leva um número: só o último escreve (outro registo a meio não fica por cima)
  const requestRef = useRef(0);
  const { setAlert } = useAlert();
  const { t } = useTranslation();

  const fetchDocuments = useCallback(() => {
    if (!companyId || !entityId) return Promise.resolve();
    const request = ++requestRef.current;
    return http
      .get(End_Points.Company_Documents_Endpoint(companyId), { params: { entityType, entityId } })
      .then((response) => {
        if (request === requestRef.current) setDocuments(response.data);
      })
      .catch((error) => {
        if (request === requestRef.current) setAlert({ open: true, message: getErrorMessage(error), type: 'error' });
      })
      .finally(() => {
        if (request === requestRef.current) setLoading(false);
      });
  }, [companyId, entityType, entityId, setAlert]);

  // Outro registo: os documentos do anterior saem logo
  const shownFor = `${companyId}|${entityType}|${entityId}`;
  const [listedFor, setListedFor] = useState(shownFor);
  if (listedFor !== shownFor) {
    setListedFor(shownFor);
    setDocuments([]);
    setLoading(true);
  }

  useEffect(() => {
    void fetchDocuments();
  }, [fetchDocuments]);

  const uploadDocument = async (file: File) => {
    if (!companyId || !entityId) return false;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('entityType', entityType);
      form.append('entityId', entityId);
      form.append('file', file);
      const response = await http.post(End_Points.Company_Documents_Endpoint(companyId), form);
      // A linha que volta não traz quem carregou (fica sem nome até a lista voltar a pedir-se)
      setDocuments((current) => [{ ...response.data, uploadedBy: null }, ...current]);
      setAlert({ open: true, message: t('documents.uploaded'), type: 'success' });
      return true;
    } catch (error) {
      setAlert({ open: true, message: getErrorMessage(error), type: 'error' });
      return false;
    } finally {
      setUploading(false);
    }
  };

  const deleteDocument = async (documentId: string) => {
    if (!companyId) return false;
    try {
      await http.delete(End_Points.Company_Document_Endpoint(companyId, documentId));
      setDocuments((current) => current.filter((document) => document.id !== documentId));
      setAlert({ open: true, message: t('documents.deleted'), type: 'success' });
      return true;
    } catch (error) {
      setAlert({ open: true, message: getErrorMessage(error), type: 'error' });
      return false;
    }
  };

  // O download passa pela API com o cookie de sessão: vem como blob e é o browser que o grava
  const downloadDocument = async (document_: CompanyDocument) => {
    if (!companyId) return;
    try {
      const response = await http.get(End_Points.Company_Document_Download_Endpoint(companyId, document_.id), {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = document_.fileName;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setAlert({ open: true, message: getErrorMessage(error), type: 'error' });
    }
  };

  return { documents, loading, uploading, refresh: fetchDocuments, uploadDocument, deleteDocument, downloadDocument };
};
