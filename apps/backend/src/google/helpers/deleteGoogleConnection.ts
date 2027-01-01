import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { decryptSecret, secretContext } from 'src/utils/crypto/secret-box';
import { PrismaGoogleRepository } from '../repositories/prisma/prisma-google-repository';
import { revokeGoogleToken } from '../clients/googleOAuth';
import { assertGoogleAccess } from './assertGoogleAccess';
import { findGoogleConnectionOfCompany } from './findGoogleConnectionOfCompany';

/**
 * Desliga uma conta: tira o acesso no Google (uma falha não impede) e apaga a ligação com
 * as regras dela. Os passos dos workflows que a usavam ficam sem conta (falham até se
 * escolher outra).
 */
export async function deleteGoogleConnection(
  userId: string,
  companyId: string,
  connectionId: string,
  repository: PrismaGoogleRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertGoogleAccess(userId, companyId, companyRepository, true);
  const connection = await findGoogleConnectionOfCompany(
    companyId,
    connectionId,
    repository,
  );
  try {
    await revokeGoogleToken(
      decryptSecret(
        connection.refreshToken,
        secretContext('company_google_connection', companyId, 'refreshToken'),
      ),
    );
  } catch {
    // Um segredo que já não decifra não impede desligar
  }
  await repository.deleteConnection(connectionId);
  return { deleted: true };
}
