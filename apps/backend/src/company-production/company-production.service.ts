import { Injectable } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyItemRepository } from 'src/company-item/repositories/prisma/prisma-company-item-repository';
import { PrismaCompanyAssetUsageRepository } from 'src/company-asset/repositories/prisma/prisma-company-asset-usage-repository';
import { PrismaCompanyProductionRepository } from './repositories/prisma/prisma-company-production-repository';
import { CreateProductionDto, UpdateProductionDto } from './dto/production.dto';
import { createProduction } from './helpers/createProduction';
import { updateProduction } from './helpers/updateProduction';
import { completeProduction } from './helpers/completeProduction';
import { undoProduction } from './helpers/undoProduction';
import { findProductions } from './helpers/findProductions';
import { findProduction } from './helpers/findProduction';
import { findProductionOptions } from './helpers/findProductionOptions';

@Injectable()
export class CompanyProductionService {
  constructor(
    private readonly productionRepository: PrismaCompanyProductionRepository,
    private readonly companyRepository: PrismaCompanyRepository,
    private readonly itemRepository: PrismaCompanyItemRepository,
    private readonly usageRepository: PrismaCompanyAssetUsageRepository,
  ) {}

  async findAll(
    userId: string,
    companyId: string,
    pagination: { skip: number; take: number },
    filters: { status?: string; itemId?: string },
  ) {
    return findProductions(
      userId,
      companyId,
      pagination,
      filters,
      this.productionRepository,
      this.companyRepository,
    );
  }

  async findOptions(userId: string, companyId: string) {
    return findProductionOptions(
      userId,
      companyId,
      this.productionRepository,
      this.companyRepository,
    );
  }

  async findOne(userId: string, companyId: string, productionId: string) {
    return findProduction(
      userId,
      companyId,
      productionId,
      this.productionRepository,
      this.companyRepository,
    );
  }

  async create(userId: string, companyId: string, dto: CreateProductionDto) {
    return createProduction(
      userId,
      companyId,
      dto,
      this.productionRepository,
      this.companyRepository,
      this.itemRepository,
      this.usageRepository,
    );
  }

  async update(
    userId: string,
    companyId: string,
    productionId: string,
    dto: UpdateProductionDto,
  ) {
    return updateProduction(
      userId,
      companyId,
      productionId,
      dto,
      this.productionRepository,
      this.companyRepository,
      this.itemRepository,
      this.usageRepository,
    );
  }

  async complete(userId: string, companyId: string, productionId: string) {
    return completeProduction(
      userId,
      companyId,
      productionId,
      this.productionRepository,
      this.companyRepository,
    );
  }

  async cancel(userId: string, companyId: string, productionId: string) {
    return undoProduction(
      userId,
      companyId,
      productionId,
      'cancel',
      this.productionRepository,
      this.companyRepository,
    );
  }

  async delete(userId: string, companyId: string, productionId: string) {
    return undoProduction(
      userId,
      companyId,
      productionId,
      'delete',
      this.productionRepository,
      this.companyRepository,
    );
  }
}
