import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../repositories/prisma/prisma-software-repository';
import { assertSoftwareAccess } from './assertSoftwareAccess';
import { findSoftwareRecord } from './findSoftwareRecord';
import { flattenSoftwareLabels } from './flattenSoftwareLabels';
import { summarizeSoftwarePayments } from './summarizeSoftwarePayments';

const DEFAULT_MONTHS = 12;

/**
 * A página de um software: ele (com o responsável, as etiquetas e as partes), as contas na
 * moeda da empresa (custos, receitas, líquido, por categoria e por mês — somadas na base, com
 * todos os pagamentos) e os repositórios do GitHub ligados. A lista dos pagamentos vem à parte,
 * às páginas (`findSoftwarePayments`).
 */
export async function findSoftwareDetail(
  userId: string,
  companyId: string,
  idOrSlug: string,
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
  const record = await findSoftwareRecord(companyId, idOrSlug, repository);
  const [software, sums, repositories, currency] = await Promise.all([
    repository.findDetail(record.id),
    repository.sumPayments(record.id),
    repository.findRepositories(record.id),
    repository.findCompanyCurrency(companyId),
  ]);
  const summary = summarizeSoftwarePayments(
    sums.map((sum) => ({
      paymentType: sum.paymentType,
      status: 'completed',
      amount: sum.total,
      exchangeRate: 1,
      paymentDate: new Date(`${sum.month}-01T00:00:00.000Z`),
      softwareCategory: sum.softwareCategory,
      count: sum.count,
    })),
    { months: months ?? DEFAULT_MONTHS, today: new Date() },
  );
  return {
    software: flattenSoftwareLabels(software),
    currency,
    ...summary,
    repositories,
  };
}
