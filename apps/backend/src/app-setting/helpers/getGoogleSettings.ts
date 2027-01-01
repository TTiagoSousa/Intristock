import { PrismaAppSettingRepository } from '../repositories/prisma/prisma-app-setting-repository';
import {
  GOOGLE_CLIENT_ID_KEY,
  GOOGLE_CLIENT_SECRET_KEY,
} from './googleSettingKeys';
import { googleRedirectUri } from './googleRedirectUri';

/** O cartão do Google em Definições → APIs: o Client ID, se há segredo (nunca o segredo) e o endereço de retorno. */
export async function getGoogleSettings(
  repository: PrismaAppSettingRepository,
) {
  const rows = await repository.findMany([
    GOOGLE_CLIENT_ID_KEY,
    GOOGLE_CLIENT_SECRET_KEY,
  ]);
  return {
    clientId: rows.find((row) => row.key === GOOGLE_CLIENT_ID_KEY)?.value ?? '',
    hasSecret: rows.some((row) => row.key === GOOGLE_CLIENT_SECRET_KEY),
    redirectUri: googleRedirectUri(),
  };
}
