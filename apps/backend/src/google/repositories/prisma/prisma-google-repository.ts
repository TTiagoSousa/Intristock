import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  CompanyGoogleConnection,
  Prisma,
} from 'src/generated/prisma/client/client';
import {
  EmailRuleFields,
  EmailRuleWithPaths,
  GoogleConnectionWithCount,
  GoogleRepository,
  LabelPathInput,
} from '../google-repository';

const WITH_COUNT = { _count: { select: { emailRules: true } } } as const;
const WITH_PATHS = { labelPaths: { orderBy: { order: 'asc' } } } as const;

@Injectable()
export class PrismaGoogleRepository implements GoogleRepository {
  constructor(private readonly prisma: PrismaService) {}

  findConnections(
    companyId: string,
    kind?: string,
  ): Promise<GoogleConnectionWithCount[]> {
    return this.prisma.companyGoogleConnection.findMany({
      where: { companyId, ...(kind ? { kind } : {}) },
      include: WITH_COUNT,
      orderBy: [{ kind: 'asc' }, { email: 'asc' }],
    });
  }

  findConnection(
    companyId: string,
    id: string,
  ): Promise<GoogleConnectionWithCount | null> {
    return this.prisma.companyGoogleConnection.findFirst({
      where: { id, companyId },
      include: WITH_COUNT,
    });
  }

  findConnectionById(id: string): Promise<CompanyGoogleConnection | null> {
    return this.prisma.companyGoogleConnection.findUnique({ where: { id } });
  }

  findConnectionByEmail(
    companyId: string,
    kind: string,
    email: string,
  ): Promise<CompanyGoogleConnection | null> {
    return this.prisma.companyGoogleConnection.findUnique({
      where: { companyId_kind_email: { companyId, kind, email } },
    });
  }

  createConnection(
    data: Prisma.CompanyGoogleConnectionUncheckedCreateInput,
  ): Promise<CompanyGoogleConnection> {
    return this.prisma.companyGoogleConnection.create({ data });
  }

  updateConnection(
    id: string,
    data: Prisma.CompanyGoogleConnectionUncheckedUpdateInput,
  ): Promise<CompanyGoogleConnection> {
    return this.prisma.companyGoogleConnection.update({ where: { id }, data });
  }

  async deleteConnection(id: string): Promise<void> {
    await this.prisma.companyGoogleConnection.delete({ where: { id } });
  }

  findRules(connectionId: string): Promise<EmailRuleWithPaths[]> {
    return this.prisma.companyEmailRule.findMany({
      where: { connectionId },
      include: WITH_PATHS,
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    });
  }

  findRule(
    connectionId: string,
    ruleId: string,
  ): Promise<EmailRuleWithPaths | null> {
    return this.prisma.companyEmailRule.findFirst({
      where: { id: ruleId, connectionId },
      include: WITH_PATHS,
    });
  }

  createRule(
    connectionId: string,
    fields: EmailRuleFields,
    labelPaths: LabelPathInput[],
  ): Promise<EmailRuleWithPaths> {
    return this.prisma.$transaction(async (tx) => {
      const last = await tx.companyEmailRule.aggregate({
        where: { connectionId },
        _max: { order: true },
      });
      return tx.companyEmailRule.create({
        data: {
          ...fields,
          connectionId,
          order: (last._max.order ?? -1) + 1,
          labelPaths: {
            create: labelPaths.map((entry, index) => ({
              path: entry.path,
              labelMode: entry.labelMode,
              order: index,
            })),
          },
        },
        include: WITH_PATHS,
      });
    });
  }

  updateRule(
    ruleId: string,
    fields: Partial<EmailRuleFields>,
    labelPaths?: LabelPathInput[],
  ): Promise<EmailRuleWithPaths> {
    return this.prisma.$transaction(async (tx) => {
      if (labelPaths) {
        await tx.companyEmailRuleLabelPath.deleteMany({ where: { ruleId } });
        await tx.companyEmailRuleLabelPath.createMany({
          data: labelPaths.map((entry, index) => ({
            ruleId,
            path: entry.path,
            labelMode: entry.labelMode,
            order: index,
          })),
        });
      }
      return tx.companyEmailRule.update({
        where: { id: ruleId },
        data: fields,
        include: WITH_PATHS,
      });
    });
  }

  async deleteRule(ruleId: string): Promise<void> {
    await this.prisma.companyEmailRule.delete({ where: { id: ruleId } });
  }

  async reorderRules(connectionId: string, ids: string[]): Promise<void> {
    await this.prisma.$transaction(
      ids.map((id, index) =>
        this.prisma.companyEmailRule.updateMany({
          where: { id, connectionId },
          data: { order: index },
        }),
      ),
    );
  }
}
