import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyBudgetRepository } from '../repositories/prisma/prisma-company-budget-repository';
import { computeBudgetActual } from './computeBudgetActual';
import { budgetProgress } from './budgetProgress';

/**
 * Os orçamentos com o real ao lado, contado ao ler (`computeBudgetActual`) e o progresso
 * (`budgetProgress`), na moeda da empresa. `target` é o nome do que o âmbito aponta.
 */
export async function findBudgets(
  userId: string,
  companyId: string,
  repository: PrismaCompanyBudgetRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes ver os orçamentos de uma empresa que não é tua',
    permission: 'budgets.view',
  });
  const budgets = await repository.findAll(companyId);
  if (budgets.length === 0) return [];

  const from = new Date(
    Math.min(...budgets.map((budget) => budget.periodStart.getTime())),
  );
  const until = new Date(
    Math.max(...budgets.map((budget) => budget.periodEnd.getTime())),
  );
  const [payments, names] = await Promise.all([
    repository.findPayments(companyId, from, until),
    repository.findScopeNames(companyId),
  ]);
  const target = (budget: (typeof budgets)[number]) =>
    budget.scope === 'supplier'
      ? (names.suppliers.find((row) => row.id === budget.supplierId) ?? null)
      : budget.scope === 'supplier_group'
        ? (names.groups.find((row) => row.id === budget.supplierGroupId) ??
          null)
        : budget.scope === 'software'
          ? (names.software.find((row) => row.id === budget.softwareId) ?? null)
          : null;

  return budgets.map((budget) => {
    const amount = Number(budget.amount);
    const { actual, count } = computeBudgetActual(budget, payments);
    return {
      ...budget,
      amount,
      target: target(budget),
      paymentCount: count,
      ...budgetProgress(amount, actual),
    };
  });
}
