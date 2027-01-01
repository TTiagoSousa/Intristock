import { CompanyGoogleConnection } from 'src/generated/prisma/client/client';

/** Uma ligação como vai para o browser: sem os tokens. */
export function googleConnectionView(
  connection: CompanyGoogleConnection & { _count?: { emailRules: number } },
) {
  return {
    id: connection.id,
    kind: connection.kind,
    email: connection.email,
    status: connection.status,
    lastError: connection.lastError,
    rulesRunAt: connection.rulesRunAt,
    rulesCount: connection._count?.emailRules ?? 0,
    scopes: connection.scopes,
    createdAt: connection.createdAt,
    updatedAt: connection.updatedAt,
  };
}
