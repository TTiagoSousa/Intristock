import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { GoogleOAuthConfig } from 'src/app-setting/helpers/readGoogleOAuthConfig';
import { encryptSecret, secretContext } from 'src/utils/crypto/secret-box';
import { PrismaGoogleRepository } from '../repositories/prisma/prisma-google-repository';
import { exchangeGoogleCode, fetchGoogleEmail } from '../clients/googleOAuth';
import { GOOGLE_KINDS, GOOGLE_SCOPES, GoogleKind } from '../googleKinds';
import { GoogleCallbackDto } from '../dto/google.dto';
import { assertGoogleAccess } from './assertGoogleAccess';
import {
  GOOGLE_STATE_AUDIENCE,
  GoogleOAuthState,
  googleStateSecret,
} from './googleOAuthState';

const logger = new Logger('GoogleConnect');

export type GoogleConnectError =
  | 'cancelled'
  | 'failed'
  | 'scopes'
  | 'no_refresh';

/**
 * O regresso do consentimento (a página `/Google/callback` passa o que o Google lá pôs).
 * O `state` tem de ser válido e da pessoa da sessão; «Cancelar» no Google volta com a razão.
 * Troca o código pelos tokens, lê o email da conta e grava (ou volta a ligar) a ligação,
 * com os tokens cifrados. Devolve para onde voltar (a empresa e a app).
 */
export async function finishGoogleConnect(
  userId: string,
  dto: GoogleCallbackDto,
  jwt: JwtService,
  config: () => Promise<GoogleOAuthConfig>,
  repository: PrismaGoogleRepository,
  companyRepository: PrismaCompanyRepository,
): Promise<{
  companySlug: string | null;
  kind: GoogleKind | null;
  connectionId: string | null;
  error: GoogleConnectError | null;
}> {
  let state: GoogleOAuthState;
  try {
    state = jwt.verify<GoogleOAuthState>(dto.state, {
      audience: GOOGLE_STATE_AUDIENCE,
      secret: googleStateSecret(),
    });
  } catch {
    return {
      companySlug: null,
      kind: null,
      connectionId: null,
      error: 'failed',
    };
  }
  if (
    state.userId !== userId ||
    !GOOGLE_KINDS.includes(state.kind as GoogleKind)
  )
    return {
      companySlug: null,
      kind: null,
      connectionId: null,
      error: 'failed',
    };
  const kind = state.kind as GoogleKind;
  const company = await assertGoogleAccess(
    userId,
    state.companyId,
    companyRepository,
    true,
  );
  const back = { companySlug: company.slug, kind };
  if (dto.error || !dto.code)
    return {
      ...back,
      connectionId: null,
      error:
        !dto.error || dto.error === 'access_denied' ? 'cancelled' : 'failed',
    };

  try {
    const tokens = await exchangeGoogleCode(await config(), dto.code);
    const granted = tokens.scope.split(/\s+/);
    // Sem as caixas marcadas no consentimento, o Google dá menos do que se pediu
    if (GOOGLE_SCOPES[kind].some((scope) => !granted.includes(scope)))
      return { ...back, connectionId: null, error: 'scopes' };
    const email = await fetchGoogleEmail(tokens.access_token);
    const existing = await repository.findConnectionByEmail(
      company.id,
      kind,
      email,
    );
    if (!tokens.refresh_token && !existing)
      return { ...back, connectionId: null, error: 'no_refresh' };
    const ctx = (field: string) =>
      secretContext('company_google_connection', company.id, field);
    const data = {
      accessToken: encryptSecret(tokens.access_token, ctx('accessToken')),
      tokenExpiresAt: new Date(Date.now() + tokens.expires_in * 1000),
      scopes: granted,
      status: 'active',
      lastError: null,
      ...(tokens.refresh_token
        ? {
            refreshToken: encryptSecret(
              tokens.refresh_token,
              ctx('refreshToken'),
            ),
          }
        : {}),
    };
    const saved = existing
      ? await repository.updateConnection(existing.id, data)
      : await repository.createConnection({
          ...data,
          refreshToken: data.refreshToken!,
          companyId: company.id,
          kind,
          email,
          createdById: userId,
        });
    return { ...back, connectionId: saved.id, error: null };
  } catch (error) {
    logger.warn(
      `Falha ao ligar a conta Google (${kind}): ${(error as Error).message}`,
    );
    return { ...back, connectionId: null, error: 'failed' };
  }
}
