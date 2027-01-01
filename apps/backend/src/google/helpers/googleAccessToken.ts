import { BadRequestException, Logger } from '@nestjs/common';
import { CompanyGoogleConnection } from 'src/generated/prisma/client/client';
import { GoogleOAuthConfig } from 'src/app-setting/helpers/readGoogleOAuthConfig';
import {
  decryptSecret,
  encryptSecret,
  secretContext,
} from 'src/utils/crypto/secret-box';
import { PrismaGoogleRepository } from '../repositories/prisma/prisma-google-repository';
import {
  GoogleAccessRevokedError,
  refreshGoogleAccessToken,
} from '../clients/googleOAuth';

const logger = new Logger('GoogleToken');

/** Renova-se com 2 minutos de folga. */
const REFRESH_BUFFER_MS = 2 * 60 * 1000;

/** Uma renovação de cada vez por ligação: quem chega a meio espera pela mesma. */
const refreshing = new Map<string, Promise<string>>();

/**
 * Um token de acesso válido de uma ligação: o guardado, se ainda dura, senão um renovado
 * pelo refresh token (e gravado). Um refresh recusado (revogado, ou os 7 dias de uma app em
 * «Testing») põe a ligação em erro com a razão: só se resolve voltando a ligar.
 */
export async function googleAccessToken(
  connection: CompanyGoogleConnection,
  repository: PrismaGoogleRepository,
  config: () => Promise<GoogleOAuthConfig>,
): Promise<string> {
  if (connection.status === 'paused')
    throw new BadRequestException(
      `A conta ${connection.email} está em pausa nas Apps ligadas`,
    );
  const ctx = (field: string) =>
    secretContext('company_google_connection', connection.companyId, field);
  const fresh =
    connection.accessToken &&
    connection.tokenExpiresAt &&
    connection.tokenExpiresAt.getTime() - Date.now() > REFRESH_BUFFER_MS;
  if (fresh) return decryptSecret(connection.accessToken!, ctx('accessToken'));

  const running = refreshing.get(connection.id);
  if (running) return running;
  const job = (async () => {
    try {
      const tokens = await refreshGoogleAccessToken(
        await config(),
        decryptSecret(connection.refreshToken, ctx('refreshToken')),
      );
      await repository.updateConnection(connection.id, {
        accessToken: encryptSecret(tokens.access_token, ctx('accessToken')),
        tokenExpiresAt: new Date(Date.now() + tokens.expires_in * 1000),
        ...(connection.status === 'error'
          ? { status: 'active', lastError: null }
          : {}),
      });
      return tokens.access_token;
    } catch (error) {
      if (error instanceof GoogleAccessRevokedError) {
        await repository
          .updateConnection(connection.id, {
            status: 'error',
            lastError: error.message,
          })
          .catch((saveError: Error) =>
            logger.warn(`Ligação ${connection.id}: ${saveError.message}`),
          );
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  })();
  refreshing.set(connection.id, job);
  try {
    return await job;
  } finally {
    refreshing.delete(connection.id);
  }
}
