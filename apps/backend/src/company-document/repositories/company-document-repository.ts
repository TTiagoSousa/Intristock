import { CompanyDocument } from 'src/generated/prisma/client/client';
import { CompanyAuditInput } from 'src/company/helpers/recordCompanyAudit';
import { DocumentEntityType } from '../helpers/documentPermission';

export interface CompanyDocumentData {
  companyId: string;
  entityType: DocumentEntityType;
  entityId: string;
  fileName: string;
  mimeType: string;
  size: number;
  storageKey: string;
  storageProvider: string;
  uploadedById: string;
}

export type CompanyDocumentAudit = Omit<CompanyAuditInput, 'entityId'>;

export interface CompanyDocumentRepository {
  /** O `companyId` do registo a que o documento se prende (null se não existir). */
  findEntityCompanyId(
    entityType: DocumentEntityType,
    entityId: string,
  ): Promise<string | null>;
  create(
    data: CompanyDocumentData,
    audit: CompanyDocumentAudit,
  ): Promise<CompanyDocument>;
  findById(id: string): Promise<CompanyDocument | null>;
  findAll(
    companyId: string,
    entityType: DocumentEntityType,
    entityId: string,
  ): Promise<unknown[]>;
  delete(id: string, audit: CompanyDocumentAudit): Promise<void>;
}
