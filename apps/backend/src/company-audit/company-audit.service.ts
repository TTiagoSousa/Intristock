import { Injectable } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { toCsv } from 'src/common/csv/toCsv';
import { PrismaCompanyAuditRepository } from './repositories/prisma/prisma-company-audit-repository';
import { FindCompanyAuditQueryDto } from './dto/find-company-audit-query.dto';
import { auditView, findCompanyAudit } from './helpers/findCompanyAudit';
import {
  AUDIT_EXPORT_LIMIT,
  auditPermission,
  auditWhere,
} from './helpers/auditFilters';
import { AUDIT_CSV_COLUMNS, auditCsvRows } from './helpers/auditCsvRows';

@Injectable()
export class CompanyAuditService {
  constructor(
    private readonly companyRepository: PrismaCompanyRepository,
    private readonly auditRepository: PrismaCompanyAuditRepository,
  ) {}

  findAll(userId: string, companyId: string, query: FindCompanyAuditQueryDto) {
    return findCompanyAudit(
      userId,
      companyId,
      query,
      this.companyRepository,
      this.auditRepository,
    );
  }

  /** O registo com os mesmos filtros em CSV (até 50 000 alterações, uma linha por campo). */
  async exportCsv(
    userId: string,
    companyId: string,
    query: FindCompanyAuditQueryDto,
  ) {
    await assertCompanyAccess(userId, companyId, this.companyRepository, {
      notYours:
        'Não podes exportar o registo de alterações de uma empresa que não é tua',
      permission: auditPermission(query),
    });
    const events = await this.auditRepository.findMany(
      auditWhere(companyId, query),
      AUDIT_EXPORT_LIMIT,
    );
    return toCsv(AUDIT_CSV_COLUMNS, auditCsvRows(events.map(auditView)));
  }
}
