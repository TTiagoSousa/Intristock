import { JwtService } from '@nestjs/jwt';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { GoogleOAuthConfig } from 'src/app-setting/helpers/readGoogleOAuthConfig';
import { buildGoogleConsentUrl } from '../clients/googleOAuth';
import { GoogleKind } from '../googleKinds';
import { assertGoogleAccess } from './assertGoogleAccess';
import {
  GOOGLE_STATE_AUDIENCE,
  GoogleOAuthState,
  googleStateSecret,
} from './googleOAuthState';

/**
 * O primeiro passo de ligar uma conta: o endereço do consentimento do Google, com a
 * empresa, a app e quem liga num `state` assinado (10 min). O regresso só o aceita da
 * mesma pessoa, com a sessão dela.
 */
export async function startGoogleConnect(
  userId: string,
  companyId: string,
  kind: GoogleKind,
  jwt: JwtService,
  config: GoogleOAuthConfig,
  companyRepository: PrismaCompanyRepository,
) {
  await assertGoogleAccess(userId, companyId, companyRepository, true);
  const payload: GoogleOAuthState = { userId, companyId, kind };
  const state = jwt.sign(payload, {
    expiresIn: '10m',
    audience: GOOGLE_STATE_AUDIENCE,
    secret: googleStateSecret(),
  });
  return { url: buildGoogleConsentUrl(config, kind, state) };
}
