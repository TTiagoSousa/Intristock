import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyAccessRepository } from '../repositories/prisma/prisma-company-access-repository';
import { memberAuditFields, memberAuditLabel } from './accessAuditFields';

/**
 * Tirar um membro. Com conta e com histórico (salários, contratos, documentos,
 * pagamentos) perde só o acesso: fica como membro sem conta, sem cargo. Sem
 * histórico sai de vez. Um membro sem conta só se apaga sem histórico — os
 * salários, os contratos e os documentos tiram-se primeiro, e com pagamentos
 * não se apaga.
 *
 * Quem tinha conta sai também dos projetos (e das tarefas de que era responsável), dos
 * projetos fixados e dos workflows da empresa — mesmo que fosse o último admin de um
 * projeto: o projeto fica e o dono (ou quem tem `projects.manage`) recupera-o.
 */
export async function removeCompanyMember(
  userId: string,
  companyId: string,
  memberId: string,
  companyRepository: PrismaCompanyRepository,
  accessRepository: PrismaCompanyAccessRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes tirar membros de uma empresa que não é tua',
    permission: 'members.manage',
  });

  const member = await accessRepository.findMemberById(companyId, memberId);
  if (!member) throw new NotFoundException('Membro não encontrado');
  if (member.userId === userId) throw new ForbiddenException('Não te podes tirar a ti próprio da empresa');

  const history = await accessRepository.countMemberHistory(memberId);
  const hasHistory = history.pays + history.contracts + history.documents + history.payments > 0;

  if (member.userId)
    await accessRepository.removeWorkAccess(companyId, member.userId, userId);

  if (member.userId && hasHistory) {
    // Sem conta ninguém responde às propostas abertas: cancelam-se
    await accessRepository.cancelOpenProposals(memberId);
    await accessRepository.updateMember(memberId, {
      userId: null,
      roleId: null,
      extraPermissions: [],
      deniedPermissions: [],
    });
    // Fica como registo: no histórico é a saída da conta
    await companyRepository.recordAudit({
      companyId,
      userId,
      entity: 'member',
      entityId: memberId,
      action: 'update',
      label: memberAuditLabel(member),
      before: memberAuditFields(member),
      after: { ...memberAuditFields(member), userId: null, roleId: null, extraPermissions: '', deniedPermissions: '' },
    });
    return;
  }

  if (hasHistory) {
    throw new ConflictException(
      history.payments > 0
        ? 'Este membro tem pagamentos registados e não se pode apagar'
        : 'Tira primeiro os salários, os contratos e os documentos deste membro',
    );
  }

  await accessRepository.deleteMember(memberId);
  await companyRepository.recordAudit({
    companyId,
    userId,
    entity: 'member',
    entityId: memberId,
    action: 'delete',
    label: memberAuditLabel(member),
    before: memberAuditFields(member),
  });
}
