import { Logger } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { GoogleOAuthConfig } from 'src/app-setting/helpers/readGoogleOAuthConfig';
import { PrismaGoogleRepository } from '../repositories/prisma/prisma-google-repository';
import { getMailboxStats } from '../clients/gmailClient';
import { getDriveAbout } from '../clients/driveClient';
import { listTaskLists } from '../clients/tasksClient';
import { assertGoogleAccess } from './assertGoogleAccess';
import { googleConnectionView } from './googleConnectionView';
import { findGoogleConnectionOfCompany } from './findGoogleConnectionOfCompany';
import { googleAccessToken } from './googleAccessToken';

const logger = new Logger('GoogleConnection');

/**
 * A página de uma conta: a ligação e os números da app, vistos agora no Google — no Gmail a
 * caixa de entrada, os lidos e todos os emails; no Drive o espaço; no Tasks as listas.
 * Uma falha a ler os números não impede a página (vem `statsError`).
 */
export async function findGoogleConnection(
  userId: string,
  companyId: string,
  connectionId: string,
  repository: PrismaGoogleRepository,
  companyRepository: PrismaCompanyRepository,
  config: () => Promise<GoogleOAuthConfig>,
) {
  await assertGoogleAccess(userId, companyId, companyRepository, false);
  const connection = await findGoogleConnectionOfCompany(
    companyId,
    connectionId,
    repository,
  );
  let stats: Record<string, unknown> | null = null;
  let statsError: string | null = null;
  if (connection.status !== 'paused') {
    try {
      const token = await googleAccessToken(connection, repository, config);
      if (connection.kind === 'gmail')
        stats = { ...(await getMailboxStats(token)) };
      else if (connection.kind === 'drive')
        stats = { ...(await getDriveAbout(token)) };
      else {
        const lists = await listTaskLists(token);
        stats = {
          lists: lists.map((list) => ({ id: list.id, title: list.title })),
        };
      }
    } catch (error) {
      statsError = (error as Error).message;
      logger.warn(`Conta ${connection.email}: ${statsError}`);
    }
  }
  const latest = await repository.findConnection(companyId, connectionId);
  return {
    ...googleConnectionView(latest ?? connection),
    stats,
    statsError,
  };
}
