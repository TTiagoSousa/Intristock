import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CompanyDocument } from 'src/generated/prisma/client/client';
import { recordCompanyAudit } from 'src/company/helpers/recordCompanyAudit';
import { DocumentEntityType } from '../../helpers/documentPermission';
import {
  CompanyDocumentAudit,
  CompanyDocumentData,
  CompanyDocumentRepository,
} from '../company-document-repository';

@Injectable()
export class PrismaCompanyDocumentRepository implements CompanyDocumentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findEntityCompanyId(
    entityType: DocumentEntityType,
    entityId: string,
  ): Promise<string | null> {
    const select = { companyId: true } as const;
    const where = { id: entityId };
    let row: { companyId: string } | null = null;
    if (entityType === 'company') {
      const company = await this.prisma.company.findUnique({
        where,
        select: { id: true },
      });
      return company?.id ?? null;
    }
    if (entityType === 'supplier')
      row = await this.prisma.companySupplier.findUnique({ where, select });
    if (entityType === 'asset')
      row = await this.prisma.companyAsset.findUnique({ where, select });
    if (entityType === 'item')
      row = await this.prisma.companyItem.findUnique({ where, select });
    if (entityType === 'invoice')
      row = await this.prisma.companyInvoice.findUnique({ where, select });
    return row?.companyId ?? null;
  }

  // A linha e o registo de alterações vão juntos
  async create(
    data: CompanyDocumentData,
    audit: CompanyDocumentAudit,
  ): Promise<CompanyDocument> {
    return this.prisma.$transaction(async (tx) => {
      const document = await tx.companyDocument.create({ data });
      await recordCompanyAudit(tx, { ...audit, entityId: document.id });
      return document;
    });
  }

  async findById(id: string): Promise<CompanyDocument | null> {
    return this.prisma.companyDocument.findUnique({ where: { id } });
  }

  async findAll(
    companyId: string,
    entityType: DocumentEntityType,
    entityId: string,
  ) {
    return this.prisma.companyDocument.findMany({
      where: { companyId, entityType, entityId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        entityType: true,
        entityId: true,
        fileName: true,
        mimeType: true,
        size: true,
        createdAt: true,
        uploadedBy: { select: { id: true, fullName: true } },
      },
    });
  }

  async delete(id: string, audit: CompanyDocumentAudit): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.companyDocument.delete({ where: { id } });
      await recordCompanyAudit(tx, { ...audit, entityId: id });
    });
  }
}
