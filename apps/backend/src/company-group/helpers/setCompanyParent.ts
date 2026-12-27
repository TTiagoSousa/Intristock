import { BadRequestException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyGroupRepository } from '../repositories/prisma/prisma-company-group-repository';
import { wouldCreateCycle } from './wouldCreateCycle';

const MAX_DEPTH = 50;

/**
 * Põe uma empresa debaixo de outra (ou tira-a do grupo com `null`). Só o dono, e a mãe também
 * tem de ser dele (as contas do grupo juntam as duas); nunca uma filha, neta… dela própria.
 */
export async function setCompanyParent(
  userId: string,
  companyId: string,
  parentId: string | null,
  companyRepository: PrismaCompanyRepository,
  groupRepository: PrismaCompanyGroupRepository,
) {
  const company = await assertCompanyAccess(
    userId,
    companyId,
    companyRepository,
    {
      notYours: 'Não podes mudar a empresa-mãe de uma empresa que não é tua',
      permission: 'owner',
    },
  );

  if (parentId) {
    const parent = await assertCompanyAccess(
      userId,
      parentId,
      companyRepository,
      {
        notYours: 'A empresa-mãe tem de ser uma empresa tua',
        permission: 'owner',
      },
    );
    if (parent.createdById !== userId)
      throw new BadRequestException('A empresa-mãe tem de ser uma empresa tua');

    // As mães da mãe nova, uma a uma (a árvore é curta)
    const parents = new Map<string, string | null>();
    let cursor: string | null = parentId;
    for (
      let depth = 0;
      cursor && depth < MAX_DEPTH && !parents.has(cursor);
      depth++
    ) {
      const next: string | null | undefined =
        await groupRepository.findParentId(cursor);
      parents.set(cursor, next ?? null);
      cursor = next ?? null;
    }
    if (wouldCreateCycle(companyId, parentId, (id) => parents.get(id))) {
      throw new BadRequestException(
        'Uma empresa não pode ficar debaixo de si própria nem de uma filial dela',
      );
    }
  }

  if ((company.parentId ?? null) === parentId) return company;

  return groupRepository.setParent(companyId, parentId, {
    userId,
    entity: 'company',
    entityId: companyId,
    action: 'update',
    label: company.name,
    before: { parentId: company.parentId },
    after: { parentId },
  });
}
