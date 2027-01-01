import { BadRequestException } from '@nestjs/common';
import { decryptSecret, secretContext } from 'src/utils/crypto/secret-box';
import { PrismaAppSettingRepository } from '../repositories/prisma/prisma-app-setting-repository';
import {
  GOOGLE_CLIENT_ID_KEY,
  GOOGLE_CLIENT_SECRET_KEY,
} from './googleSettingKeys';
import { googleRedirectUri } from './googleRedirectUri';

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

/**
 * O cliente OAuth do Google que o admin guardou em Definições → APIs, com o segredo
 * decifrado. Sem ele não se liga nenhuma conta (nem se renovam os tokens).
 */
export async function readGoogleOAuthConfig(
  repository: PrismaAppSettingRepository,
): Promise<GoogleOAuthConfig> {
  const rows = await repository.findMany([
    GOOGLE_CLIENT_ID_KEY,
    GOOGLE_CLIENT_SECRET_KEY,
  ]);
  const clientId = rows.find((row) => row.key === GOOGLE_CLIENT_ID_KEY)?.value;
  const secretRow = rows.find((row) => row.key === GOOGLE_CLIENT_SECRET_KEY);
  if (!clientId || !secretRow)
    throw new BadRequestException(
      'O Google ainda não está configurado — o administrador põe o Client ID e o segredo em Definições → APIs',
    );
  return {
    clientId,
    clientSecret: decryptSecret(
      secretRow.value,
      secretContext('app_setting', GOOGLE_CLIENT_SECRET_KEY, 'value'),
    ),
    redirectUri: googleRedirectUri(),
  };
}
