import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CompanySoftware } from 'src/generated/prisma/client/client';
import {
  CompanySoftwarePaymentRow,
  SoftwareComponentInput,
  SoftwareDetailRow,
  SoftwareInput,
  SoftwareListRow,
  SoftwarePaymentRow,
  SoftwarePaymentSum,
  SoftwarePerson,
  SoftwareRepository,
} from '../software-repository';

const PERSON = { select: { id: true, fullName: true, email: true } };
const LABELS = {
  select: { label: { select: { id: true, name: true, color: true } } },
  orderBy: { label: { name: 'asc' as const } },
};

@Injectable()
export class PrismaSoftwareRepository implements SoftwareRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(companyId: string): Promise<SoftwareListRow[]> {
    return this.prisma.companySoftware.findMany({
      where: { companyId },
      orderBy: { name: 'asc' },
      include: {
        owner: PERSON,
        labels: LABELS,
        _count: {
          select: { payments: true, repositories: true, components: true },
        },
      },
    });
  }

  findById(companyId: string, id: string): Promise<CompanySoftware | null> {
    return this.prisma.companySoftware.findFirst({ where: { id, companyId } });
  }

  findBySlug(companyId: string, slug: string): Promise<CompanySoftware | null> {
    return this.prisma.companySoftware.findUnique({
      where: { companyId_slug: { companyId, slug } },
    });
  }

  findDetail(id: string): Promise<SoftwareDetailRow> {
    return this.prisma.companySoftware.findUniqueOrThrow({
      where: { id },
      include: {
        owner: PERSON,
        labels: LABELS,
        components: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] },
      },
    });
  }

  create(
    data: SoftwareInput & { companyId: string; createdById: string },
    labelIds: string[],
  ) {
    return this.prisma.companySoftware.create({
      data: {
        ...data,
        labels: { create: labelIds.map((labelId) => ({ labelId })) },
      },
    });
  }

  // Com `labelIds`, as etiquetas passam a ser essas (as outras saem)
  update(id: string, data: Partial<SoftwareInput>, labelIds?: string[]) {
    return this.prisma.companySoftware.update({
      where: { id },
      data: {
        ...data,
        ...(labelIds && {
          labels: {
            deleteMany: {},
            create: labelIds.map((labelId) => ({ labelId })),
          },
        }),
      },
    });
  }

  // Os pagamentos, os repositórios, os projetos e os workflows ficam, sem o software (SetNull);
  // as partes e as ligações às etiquetas vão com ele
  async delete(id: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.companyPayment.updateMany({
        where: { softwareId: id },
        data: { softwareCategory: null },
      }),
      this.prisma.companySoftware.delete({ where: { id } }),
    ]);
  }

  async findPayments(
    softwareId: string,
    page: { skip: number; take: number },
  ): Promise<{ items: SoftwarePaymentRow[]; total: number }> {
    const [rows, total] = await Promise.all([
      this.prisma.companyPayment.findMany({
        where: { softwareId },
        orderBy: [
          { paymentDate: 'desc' },
          { createdAt: 'desc' },
          { id: 'asc' },
        ],
        skip: page.skip,
        take: page.take,
        select: {
          id: true,
          paymentType: true,
          partyType: true,
          status: true,
          amount: true,
          exchangeRate: true,
          paymentDate: true,
          description: true,
          reference: true,
          softwareCategory: true,
          currency: { select: { id: true, shortCode: true, symbol: true } },
          supplier: { select: { id: true, name: true, slug: true } },
        },
      }),
      this.prisma.companyPayment.count({ where: { softwareId } }),
    ]);
    return {
      items: rows.map((row) => ({
        ...row,
        amount: Number(row.amount),
        exchangeRate: Number(row.exchangeRate),
      })),
      total,
    };
  }

  // Só os concluídos e só pagamentos e recebimentos (as transferências internas não contam)
  sumPayments(softwareId: string): Promise<SoftwarePaymentSum[]> {
    return this.prisma.$queryRaw<SoftwarePaymentSum[]>`
      SELECT "paymentType",
             "softwareCategory",
             to_char("paymentDate", 'YYYY-MM') AS "month",
             SUM("amount" * "exchangeRate")::float8 AS "total",
             COUNT(*)::int AS "count"
      FROM "CompanyPayment"
      WHERE "softwareId" = ${softwareId}
        AND "status" = 'completed'
        AND "paymentType" IN ('pay', 'receive')
      GROUP BY 1, 2, 3`;
  }

  // Só os concluídos contam nas contas: os outros nem se leem
  async findCompanyPayments(
    companyId: string,
  ): Promise<CompanySoftwarePaymentRow[]> {
    const rows = await this.prisma.companyPayment.findMany({
      where: { companyId, softwareId: { not: null }, status: 'completed' },
      select: {
        softwareId: true,
        paymentType: true,
        status: true,
        amount: true,
        exchangeRate: true,
        paymentDate: true,
        softwareCategory: true,
      },
    });
    return rows.map((row) => ({
      ...row,
      softwareId: row.softwareId!,
      amount: Number(row.amount),
      exchangeRate: Number(row.exchangeRate),
    }));
  }

  findRepositories(softwareId: string) {
    return this.prisma.githubRepository.findMany({
      where: { softwareId },
      orderBy: { fullName: 'asc' },
      select: {
        id: true,
        fullName: true,
        htmlUrl: true,
        private: true,
        watched: true,
        description: true,
        issuesSyncedAt: true,
        connection: {
          select: {
            id: true,
            name: true,
            accountLogin: true,
            canWriteIssues: true,
            paused: true,
            pollMinutes: true,
            lastError: true,
          },
        },
      },
    });
  }

  async findCompanyCurrency(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: {
        currency: { select: { id: true, shortCode: true, symbol: true } },
      },
    });
    return company?.currency ?? null;
  }

  async findOpenIssues(companyId: string) {
    const rows = await this.prisma.githubIssue.findMany({
      where: {
        companyId,
        state: 'open',
        repository: { softwareId: { not: null } },
      },
      select: {
        kind: true,
        status: true,
        repository: { select: { softwareId: true } },
      },
    });
    return rows.map((row) => ({
      softwareId: row.repository.softwareId!,
      kind: row.kind,
      status: row.status,
    }));
  }

  async findPeople(
    companyId: string,
    ownerUserId: string,
  ): Promise<SoftwarePerson[]> {
    const [owner, members] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: ownerUserId }, ...PERSON }),
      this.prisma.companyMember.findMany({
        where: { companyId, status: 'active', userId: { not: null } },
        select: { user: PERSON },
      }),
    ]);
    const people = new Map<string, SoftwarePerson>();
    if (owner) people.set(owner.id, owner);
    for (const member of members)
      if (member.user) people.set(member.user.id, member.user);
    return [...people.values()].sort((a, b) =>
      a.fullName.localeCompare(b.fullName),
    );
  }

  findLabels(companyId: string) {
    return this.prisma.companySoftwareLabel.findMany({
      where: { companyId },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        color: true,
        _count: { select: { software: true } },
      },
    });
  }

  countLabels(companyId: string, ids: string[]) {
    return this.prisma.companySoftwareLabel.count({
      where: { companyId, id: { in: ids } },
    });
  }

  findLabel(companyId: string, id: string) {
    return this.prisma.companySoftwareLabel.findFirst({
      where: { companyId, id },
      select: { id: true, name: true, color: true },
    });
  }

  createLabel(data: { companyId: string; name: string; color: number }) {
    return this.prisma.companySoftwareLabel.create({
      data,
      select: { id: true, name: true, color: true },
    });
  }

  updateLabel(id: string, data: { name?: string; color?: number }) {
    return this.prisma.companySoftwareLabel.update({
      where: { id },
      data,
      select: { id: true, name: true, color: true },
    });
  }

  // As ligações aos softwares vão com ela (Cascade)
  async deleteLabel(id: string): Promise<void> {
    await this.prisma.companySoftwareLabel.delete({ where: { id } });
  }

  findComponents(softwareId: string) {
    return this.prisma.companySoftwareComponent.findMany({
      where: { softwareId },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
  }

  findComponent(softwareId: string, id: string) {
    return this.prisma.companySoftwareComponent.findFirst({
      where: { softwareId, id },
    });
  }

  // Entra no fim da lista
  async createComponent(softwareId: string, data: SoftwareComponentInput) {
    const last = await this.prisma.companySoftwareComponent.aggregate({
      where: { softwareId },
      _max: { position: true },
    });
    return this.prisma.companySoftwareComponent.create({
      data: { ...data, softwareId, position: (last._max.position ?? -1) + 1 },
    });
  }

  updateComponent(id: string, data: Partial<SoftwareComponentInput>) {
    return this.prisma.companySoftwareComponent.update({
      where: { id },
      data,
    });
  }

  async deleteComponent(id: string): Promise<void> {
    await this.prisma.companySoftwareComponent.delete({ where: { id } });
  }

  async reorderComponents(ids: string[]): Promise<void> {
    await this.prisma.$transaction(
      ids.map((id, position) =>
        this.prisma.companySoftwareComponent.update({
          where: { id },
          data: { position },
        }),
      ),
    );
  }
}
