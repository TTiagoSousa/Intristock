import { BadRequestException, Injectable } from '@nestjs/common';
import { CSV_MAX_ROWS, toCsv } from 'src/common/csv/toCsv';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { CompanyPermission } from 'src/company/permissions/companyPermissions';
import { PrismaCompanyStockRepository } from 'src/company-stock/repositories/prisma/prisma-company-stock-repository';
import { PrismaTimeTrackingRepository } from 'src/time-tracking/repositories/prisma/prisma-time-tracking-repository';
import {
  resolveTimezone,
  startOfLocalDay,
} from 'src/time-tracking/helpers/localDay';
import { calculateDepreciation } from 'src/company-asset/helpers/calculateDepreciation';
import { PrismaCompanyExportRepository } from './repositories/prisma-company-export-repository';
import {
  ExportEntriesQueryDto,
  ExportPaymentsQueryDto,
} from './dto/export-entries-query.dto';
import {
  assetColumns,
  paymentColumns,
  stockBalanceColumns,
  stockMovementColumns,
  supplierColumns,
  timeEntryColumns,
} from './helpers/exportColumns';

const DAY_MS = 24 * 60 * 60 * 1000;
const ALL = { skip: 0, take: CSV_MAX_ROWS };

/** Cada exportação: a permissão de ver a lista, as linhas (até `CSV_MAX_ROWS`) e o CSV. */
@Injectable()
export class CompanyExportService {
  constructor(
    private readonly repository: PrismaCompanyExportRepository,
    private readonly companyRepository: PrismaCompanyRepository,
    private readonly stockRepository: PrismaCompanyStockRepository,
    private readonly timeTrackingRepository: PrismaTimeTrackingRepository,
  ) {}

  private assertView(
    userId: string,
    companyId: string,
    permission: CompanyPermission,
  ) {
    return assertCompanyAccess(userId, companyId, this.companyRepository, {
      notYours: 'Não podes exportar dados de uma empresa que não é tua',
      permission,
    });
  }

  async payments(
    userId: string,
    companyId: string,
    query: ExportPaymentsQueryDto,
  ) {
    await this.assertView(userId, companyId, 'payments.view');
    if (query.from && query.to && query.from > query.to)
      throw new BadRequestException('A data de início vem depois da de fim');
    const [rows, currency] = await Promise.all([
      this.repository.findPayments(companyId, {
        q: query.q?.trim() || undefined,
        paymentType: query.paymentType,
        status: query.status,
        from: query.from,
        to: query.to,
        supplierId: query.supplierId,
        supplierGroupId: query.supplierGroupId,
        bankAccountId: query.bankAccountId,
        currencyId: query.currencyId,
        softwareId: query.softwareId,
        sort: query.sort,
      }),
      this.repository.findCompanyCurrency(companyId),
    ]);
    return toCsv(paymentColumns(currency), rows);
  }

  async stockBalance(userId: string, companyId: string, asOf?: string) {
    await this.assertView(userId, companyId, 'stock.view');
    const [page, currency] = await Promise.all([
      this.stockRepository.findBalancePage(companyId, ALL, asOf),
      this.repository.findCompanyCurrency(companyId),
    ]);
    return toCsv(stockBalanceColumns(currency), page.items);
  }

  async stockMovements(userId: string, companyId: string, itemId?: string) {
    await this.assertView(userId, companyId, 'stock.view');
    const [page, currency] = await Promise.all([
      this.stockRepository.findPageByCompanyId(companyId, ALL, itemId),
      this.repository.findCompanyCurrency(companyId),
    ]);
    return toCsv(stockMovementColumns(currency), page.items);
  }

  async assets(userId: string, companyId: string) {
    await this.assertView(userId, companyId, 'assets.view');
    const rows = await this.repository.findAssets(companyId);
    return toCsv(
      assetColumns,
      rows.map((asset) => ({ ...asset, ...calculateDepreciation(asset) })),
    );
  }

  async suppliers(userId: string, companyId: string) {
    await this.assertView(userId, companyId, 'suppliers.view');
    return toCsv(
      supplierColumns,
      await this.repository.findSuppliers(companyId),
    );
  }

  async timeEntries(
    userId: string,
    companyId: string,
    query: ExportEntriesQueryDto,
  ) {
    await this.assertView(userId, companyId, 'timesheet.view');
    const timeZone = resolveTimezone(query.tz);
    const from = startOfLocalDay(query.from, timeZone);
    const to = new Date(startOfLocalDay(query.to, timeZone).getTime() + DAY_MS);
    const { rows } = await this.timeTrackingRepository.findEntriesPage(
      {
        companyId,
        from,
        to,
        connectionId: query.connectionId,
        clientId: query.clientId,
        personId: query.personId,
      },
      query.status,
      0,
      CSV_MAX_ROWS,
    );
    return toCsv(timeEntryColumns, rows);
  }
}
