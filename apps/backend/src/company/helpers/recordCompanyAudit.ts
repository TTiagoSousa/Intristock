import { Prisma, PrismaClient } from 'src/generated/prisma/client/client';

type Db = Pick<PrismaClient, 'companyAuditEvent'> | Prisma.TransactionClient;

export type CompanyAuditAction = 'create' | 'update' | 'delete' | 'status';

export interface CompanyAuditInput {
  companyId: string;
  userId: string | null;
  /** payment, invoice, supplier, item, stock_movement, asset, member, role, bank_account, company… */
  entity: string;
  entityId: string;
  action: CompanyAuditAction;
  /** O nome legível do registo no momento (a referência do pagamento, o nome do fornecedor…) */
  label?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

// Campos que nunca entram no registo: segredos, identificadores pessoais (IBAN, NIF, Segurança
// Social, CC, data de nascimento, morada) e ruído
const SKIP = new Set([
  'password',
  'passwordHash',
  'token',
  'secret',
  'apiKey',
  'apiSecret',
  'encryptedKey',
  'encryptedSecret',
  'iban',
  'taxNumber',
  'nif',
  'socialSecurityNumber',
  'idDocumentNumber',
  'birthDate',
  'addressLine',
  'postalCode',
  'phone',
  'storageKey',
  'id',
  'companyId',
  'slug',
  'createdById',
  'createdAt',
  'updatedAt',
]);

const plain = (value: unknown): unknown => {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  // Um Decimal do Prisma: o texto dele (sem perder casas)
  if (value !== null && typeof value === 'object' && 'toFixed' in value) return (value as { toString(): string }).toString();
  return value;
};

/** O que mudou entre `before` e `after`, campo a campo: { campo: [antes, depois] }. */
export const diffAuditFields = (before?: Record<string, unknown> | null, after?: Record<string, unknown> | null) => {
  const changes: Record<string, [unknown, unknown]> = {};
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  for (const key of keys) {
    if (SKIP.has(key)) continue;
    const a = plain(before?.[key]);
    const b = plain(after?.[key]);
    if (a !== null && typeof a === 'object') continue;
    if (b !== null && typeof b === 'object') continue;
    if (a !== b) changes[key] = [a, b];
  }
  return changes;
};

/**
 * Grava uma linha no registo de alterações da empresa (`CompanyAuditEvent`). Chama-se dentro da
 * transação da operação quando há uma, para a linha e a mudança irem juntas. Uma atualização sem
 * nada mudado não grava.
 */
export const recordCompanyAudit = async (db: Db, input: CompanyAuditInput) => {
  const changes = diffAuditFields(input.before, input.after);
  if (input.action === 'update' && Object.keys(changes).length === 0) return;
  await db.companyAuditEvent.create({
    data: {
      companyId: input.companyId,
      userId: input.userId,
      entity: input.entity,
      entityId: input.entityId,
      action: input.action,
      label: input.label ?? null,
      changes: changes as Prisma.InputJsonValue,
    },
  });
};
