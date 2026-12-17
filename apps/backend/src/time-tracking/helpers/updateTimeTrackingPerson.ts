import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaTimeTrackingRepository } from '../repositories/prisma/prisma-time-tracking-repository';
import { UpdateTimeTrackingPersonDto } from '../dto/time-tracking.dto';
import { assertTimesheetAccess } from './assertTimesheetAccess';

/**
 * A quem vão as horas de uma pessoa da app: um membro da empresa (os ganhos pessoais vão
 * para a conta dele, se tiver), o dono da empresa (`owner`, que não é membro) ou ninguém; e o
 * que a empresa lhe paga: o preço fixo por hora (`payRate`), a % do valor das horas (`payPct`, vazio =
 * 100%) e a % em cada cliente (`clientShares`, substitui as que havia), e a retenção disso.
 */
export async function updateTimeTrackingPerson(
  userId: string,
  companyId: string,
  personId: string,
  dto: UpdateTimeTrackingPersonDto,
  repository: PrismaTimeTrackingRepository,
  companyRepository: PrismaCompanyRepository,
) {
  const company = await assertTimesheetAccess(userId, companyId, companyRepository, true);
  const person = await repository.findPerson(companyId, personId);
  if (!person) throw new NotFoundException('Pessoa não encontrada');
  if (dto.owner && dto.memberId) throw new BadRequestException('Escolhe um membro ou o dono, não os dois');

  // As % por cliente: cada cliente uma vez e da mesma ligação que a pessoa
  const shares = dto.clientShares?.map((share) => ({ clientId: share.clientId, payPct: share.payPct }));
  if (shares?.length) {
    if (new Set(shares.map((share) => share.clientId)).size !== shares.length)
      throw new BadRequestException('Cada cliente só pode ter uma %');
    const clients = await repository.findClientIds(
      companyId,
      shares.map((share) => share.clientId),
    );
    if (clients.length !== shares.length || clients.some((client) => client.connectionId !== person.connectionId))
      throw new BadRequestException('Há clientes que não são desta ligação');
  }

  // O que a empresa lhe paga (só o que vier)
  const pay = {
    ...(dto.payRate !== undefined ? { payRate: dto.payRate } : {}),
    ...(dto.payWithholdingPct !== undefined ? { payWithholdingPct: dto.payWithholdingPct } : {}),
    ...(dto.payPct !== undefined ? { payPct: dto.payPct } : {}),
  };
  // Só se mexe na ligação quando ela vem no pedido
  const linking = dto.owner !== undefined || dto.memberId !== undefined;
  if (!linking) {
    await repository.updatePerson(personId, pay, shares);
    return { updated: true };
  }

  if (dto.owner) {
    await repository.updatePerson(personId, { ...pay, memberId: null, userId: company.createdById }, shares);
    return { updated: true };
  }
  if (dto.memberId) {
    const member = await repository.findMember(companyId, dto.memberId);
    if (!member) throw new BadRequestException('Esse membro não é desta empresa');
    await repository.updatePerson(personId, { ...pay, memberId: member.id, userId: member.userId }, shares);
    return { updated: true };
  }
  await repository.updatePerson(personId, { ...pay, memberId: null, userId: null }, shares);
  return { updated: true };
}
