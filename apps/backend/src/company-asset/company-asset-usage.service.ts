import { Injectable } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyAssetUsageRepository } from './repositories/prisma/prisma-company-asset-usage-repository';
import {
  CreateAssetUsageDto,
  UpdateAssetUsageDto,
} from './dto/asset-usage.dto';
import { findCompanyAsset } from './helpers/findCompanyAsset';
import { findAssetSchedule } from './helpers/findAssetSchedule';
import { findAssetUsage } from './helpers/findAssetUsage';
import { createAssetUsage } from './helpers/createAssetUsage';
import { updateAssetUsage } from './helpers/updateAssetUsage';
import { deleteAssetUsage } from './helpers/deleteAssetUsage';

// A página de um ativo: a ficha com o uso, o mapa de amortizações e as horas da máquina
@Injectable()
export class CompanyAssetUsageService {
  constructor(
    private readonly usageRepository: PrismaCompanyAssetUsageRepository,
    private readonly companyRepository: PrismaCompanyRepository,
  ) {}

  async findOne(userId: string, companyId: string, assetId: string) {
    return findCompanyAsset(
      userId,
      companyId,
      assetId,
      this.usageRepository,
      this.companyRepository,
    );
  }

  async findSchedule(userId: string, companyId: string, assetId: string) {
    return findAssetSchedule(
      userId,
      companyId,
      assetId,
      this.usageRepository,
      this.companyRepository,
    );
  }

  async findUsage(
    userId: string,
    companyId: string,
    assetId: string,
    pagination: { skip: number; take: number },
  ) {
    return findAssetUsage(
      userId,
      companyId,
      assetId,
      pagination,
      this.usageRepository,
      this.companyRepository,
    );
  }

  async createUsage(
    userId: string,
    companyId: string,
    assetId: string,
    dto: CreateAssetUsageDto,
  ) {
    return createAssetUsage(
      userId,
      companyId,
      assetId,
      dto,
      this.usageRepository,
      this.companyRepository,
    );
  }

  async updateUsage(
    userId: string,
    companyId: string,
    assetId: string,
    usageId: string,
    dto: UpdateAssetUsageDto,
  ) {
    return updateAssetUsage(
      userId,
      companyId,
      assetId,
      usageId,
      dto,
      this.usageRepository,
      this.companyRepository,
    );
  }

  async deleteUsage(
    userId: string,
    companyId: string,
    assetId: string,
    usageId: string,
  ) {
    return deleteAssetUsage(
      userId,
      companyId,
      assetId,
      usageId,
      this.usageRepository,
      this.companyRepository,
    );
  }
}
