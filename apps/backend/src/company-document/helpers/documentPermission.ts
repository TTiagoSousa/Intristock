import { CompanyAccessPermission } from 'src/company/helpers/assertCompanyAccess';

/** A que se pode prender um documento solto da empresa. */
export const DOCUMENT_ENTITY_TYPES = [
  'company',
  'supplier',
  'asset',
  'item',
  'invoice',
] as const;
export type DocumentEntityType = (typeof DOCUMENT_ENTITY_TYPES)[number];

export type DocumentAction = 'view' | 'upload' | 'delete';

// A área das permissões de cada tipo (`COMPANY_PERMISSION_AREAS`)
const AREA: Record<
  DocumentEntityType,
  'settings' | 'suppliers' | 'assets' | 'items' | 'invoices'
> = {
  company: 'settings',
  supplier: 'suppliers',
  asset: 'assets',
  item: 'items',
  invoice: 'invoices',
};

export const isDocumentEntityType = (
  value: string,
): value is DocumentEntityType =>
  (DOCUMENT_ENTITY_TYPES as readonly string[]).includes(value);

/**
 * A permissão que cada ação pede: os documentos seguem a área do registo a que pertencem. Ver
 * pede o `view`; carregar, o `create` ou o `edit` (basta um); apagar, o `delete`. Os da empresa
 * são das definições, que só têm `view` e `edit`.
 */
export function documentPermission(
  entityType: DocumentEntityType,
  action: DocumentAction,
): CompanyAccessPermission {
  const area = AREA[entityType];
  if (action === 'view') return `${area}.view`;
  if (area === 'settings') return 'settings.edit';
  if (action === 'upload') return [`${area}.create`, `${area}.edit`];
  return `${area}.delete`;
}
