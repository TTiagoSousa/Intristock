import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanySupplierRepository } from 'src/company-supplier/repositories/prisma/prisma-company-supplier-repository';
import { generateSupplierSlug } from 'src/company-supplier/helpers/generateSupplierSlug';
import { PrismaTimeTrackingRepository } from '../repositories/prisma/prisma-time-tracking-repository';
import { UpdateTimeTrackingClientDto } from '../dto/time-tracking.dto';
import { assertTimesheetAccess } from './assertTimesheetAccess';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';

/**
 * O que um cliente da app é aqui: o cliente (fornecedor) da empresa a que se liga — um que já
 * existe, ou um novo com o nome dele (`createSupplier`, particular ou empresa, de pagamento
 * direto) —, o preço por hora que vale mais que o da app (e os preços com data, `rates`: cada um a
 * partir do dia dele), como se cobra, se paga ao mês ou pelas horas e a retenção.
 */
export async function updateTimeTrackingClient(
  userId: string,
  companyId: string,
  clientId: string,
  dto: UpdateTimeTrackingClientDto,
  repository: PrismaTimeTrackingRepository,
  companyRepository: PrismaCompanyRepository,
  supplierRepository: PrismaCompanySupplierRepository,
) {
  await assertTimesheetAccess(userId, companyId, companyRepository, true);
  const client = await repository.findClient(companyId, clientId);
  if (!client) throw new NotFoundException('Cliente não encontrado');
  if (dto.createSupplier && dto.supplierId)
    throw new BadRequestException('Escolhe um cliente da empresa ou cria um novo, não os dois');

  let supplierId = dto.supplierId;
  if (supplierId && !(await repository.findSupplier(companyId, supplierId)))
    throw new BadRequestException('Esse cliente não é desta empresa');
  if (dto.createSupplier) {
    // Criar um cliente da empresa é criar um fornecedor: pede também a permissão dele
    await assertCompanyAccess(userId, companyId, companyRepository, {
      notYours: 'Não podes criar clientes nesta empresa',
      permission: 'suppliers.create',
    });
    const slug = await generateSupplierSlug(companyId, client.name, supplierRepository);
    const supplier = await supplierRepository.create({
      companyId,
      name: client.name,
      slug,
      type: dto.createSupplier,
      // Um cliente não tem conta para onde se lhe paga
      paymentMethod: 'direct',
    });
    supplierId = supplier.id;
  }

  let rates = dto.rates?.map((rate) => ({ fromDate: rate.fromDate, hourlyRate: rate.hourlyRate }));
  if (rates) {
    // 2026-02-31 passa no formato mas não é um dia
    const isDay = (day: string) => {
      const date = new Date(`${day}T00:00:00Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day;
    };
    if (rates.some((rate) => !isDay(rate.fromDate)))
      throw new BadRequestException('Uma das datas dos preços não existe');
    if (new Set(rates.map((rate) => rate.fromDate)).size !== rates.length)
      throw new BadRequestException('Há dois preços no mesmo dia');
    rates = rates.sort((a, b) => a.fromDate.localeCompare(b.fromDate));
  }

  await repository.updateClientWithRates(
    clientId,
    {
      supplierId,
      hourlyRate: dto.hourlyRate,
      billing: dto.billing,
      billingCycle: dto.billingCycle,
      withholdingPct: dto.withholdingPct,
    },
    rates,
  );
  return { updated: true };
}
