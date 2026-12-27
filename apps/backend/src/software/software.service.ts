import { Injectable } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from './repositories/prisma/prisma-software-repository';
import { CreateSoftwareDto, UpdateSoftwareDto } from './dto/software.dto';
import { findSoftwareList } from './helpers/findSoftwareList';
import { findSoftwareDetail } from './helpers/findSoftwareDetail';
import { findSoftwarePayments } from './helpers/findSoftwarePayments';
import { createSoftware } from './helpers/createSoftware';
import { updateSoftware } from './helpers/updateSoftware';
import { deleteSoftware } from './helpers/deleteSoftware';
import { findSoftwareOverview } from './helpers/findSoftwareOverview';
import { findSoftwarePeople } from './helpers/findSoftwarePeople';
import { findSoftwareLabels } from './helpers/labels/findSoftwareLabels';
import { createSoftwareLabel } from './helpers/labels/createSoftwareLabel';
import { updateSoftwareLabel } from './helpers/labels/updateSoftwareLabel';
import { deleteSoftwareLabel } from './helpers/labels/deleteSoftwareLabel';
import { createSoftwareComponent } from './helpers/components/createSoftwareComponent';
import { updateSoftwareComponent } from './helpers/components/updateSoftwareComponent';
import { deleteSoftwareComponent } from './helpers/components/deleteSoftwareComponent';
import { reorderSoftwareComponents } from './helpers/components/reorderSoftwareComponents';
import {
  CreateSoftwareComponentDto,
  UpdateSoftwareComponentDto,
} from './dto/software-component.dto';
import {
  CreateSoftwareLabelDto,
  UpdateSoftwareLabelDto,
} from './dto/software-label.dto';

/**
 * O software de uma empresa (módulo `software`): as apps e os sites, com os pagamentos, as partes
 * e as etiquetas de cada um, e o painel de todos.
 */
@Injectable()
export class SoftwareService {
  constructor(
    private readonly repository: PrismaSoftwareRepository,
    private readonly companyRepository: PrismaCompanyRepository,
  ) {}

  findAll(userId: string, companyId: string) {
    return findSoftwareList(
      userId,
      companyId,
      this.repository,
      this.companyRepository,
    );
  }

  findOne(
    userId: string,
    companyId: string,
    idOrSlug: string,
    months?: number,
  ) {
    return findSoftwareDetail(
      userId,
      companyId,
      idOrSlug,
      months,
      this.repository,
      this.companyRepository,
    );
  }

  findPayments(
    userId: string,
    companyId: string,
    idOrSlug: string,
    page?: number,
  ) {
    return findSoftwarePayments(
      userId,
      companyId,
      idOrSlug,
      page,
      this.repository,
      this.companyRepository,
    );
  }

  create(userId: string, companyId: string, dto: CreateSoftwareDto) {
    return createSoftware(
      userId,
      companyId,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  update(
    userId: string,
    companyId: string,
    softwareId: string,
    dto: UpdateSoftwareDto,
  ) {
    return updateSoftware(
      userId,
      companyId,
      softwareId,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  delete(userId: string, companyId: string, softwareId: string) {
    return deleteSoftware(
      userId,
      companyId,
      softwareId,
      this.repository,
      this.companyRepository,
    );
  }

  overview(userId: string, companyId: string, months?: number) {
    return findSoftwareOverview(
      userId,
      companyId,
      months,
      this.repository,
      this.companyRepository,
    );
  }

  people(userId: string, companyId: string) {
    return findSoftwarePeople(
      userId,
      companyId,
      this.repository,
      this.companyRepository,
    );
  }

  findLabels(userId: string, companyId: string) {
    return findSoftwareLabels(
      userId,
      companyId,
      this.repository,
      this.companyRepository,
    );
  }

  createLabel(userId: string, companyId: string, dto: CreateSoftwareLabelDto) {
    return createSoftwareLabel(
      userId,
      companyId,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  updateLabel(
    userId: string,
    companyId: string,
    labelId: string,
    dto: UpdateSoftwareLabelDto,
  ) {
    return updateSoftwareLabel(
      userId,
      companyId,
      labelId,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  deleteLabel(userId: string, companyId: string, labelId: string) {
    return deleteSoftwareLabel(
      userId,
      companyId,
      labelId,
      this.repository,
      this.companyRepository,
    );
  }

  createComponent(
    userId: string,
    companyId: string,
    softwareId: string,
    dto: CreateSoftwareComponentDto,
  ) {
    return createSoftwareComponent(
      userId,
      companyId,
      softwareId,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  updateComponent(
    userId: string,
    companyId: string,
    softwareId: string,
    componentId: string,
    dto: UpdateSoftwareComponentDto,
  ) {
    return updateSoftwareComponent(
      userId,
      companyId,
      softwareId,
      componentId,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  deleteComponent(
    userId: string,
    companyId: string,
    softwareId: string,
    componentId: string,
  ) {
    return deleteSoftwareComponent(
      userId,
      companyId,
      softwareId,
      componentId,
      this.repository,
      this.companyRepository,
    );
  }

  reorderComponents(
    userId: string,
    companyId: string,
    softwareId: string,
    ids: string[],
  ) {
    return reorderSoftwareComponents(
      userId,
      companyId,
      softwareId,
      ids,
      this.repository,
      this.companyRepository,
    );
  }
}
