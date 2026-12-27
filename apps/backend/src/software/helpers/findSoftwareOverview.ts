import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../repositories/prisma/prisma-software-repository';
import { assertSoftwareAccess } from './assertSoftwareAccess';
import { flattenSoftwareLabels } from './flattenSoftwareLabels';
import { summarizeSoftwareOverview } from './summarizeSoftwareOverview';

const DEFAULT_MONTHS = 12;

/** O painel de todo o software da empresa (a «Visão geral» do módulo). */
export async function findSoftwareOverview(
  userId: string,
  companyId: string,
  months: number | undefined,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.view',
  );
  const [software, payments, labels, currency, openIssues] = await Promise.all([
    repository.findAll(companyId),
    repository.findCompanyPayments(companyId),
    repository.findLabels(companyId),
    repository.findCompanyCurrency(companyId),
    repository.findOpenIssues(companyId),
  ]);
  return {
    currency,
    ...summarizeSoftwareOverview(
      software.map(flattenSoftwareLabels),
      payments,
      labels.map(({ id, name, color }) => ({ id, name, color })),
      { months: months ?? DEFAULT_MONTHS, today: new Date() },
      openIssues,
    ),
  };
}
