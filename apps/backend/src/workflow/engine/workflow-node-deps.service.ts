import { Injectable } from '@nestjs/common';
import { ProjectTaskService } from 'src/company-project/project-task.service';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { NotificationService } from 'src/notification/notification.service';
import { CompanyPaymentService } from 'src/company-payment/company-payment.service';
import { CreateCompanyPaymentDto } from 'src/company-payment/dto/create-company-payment.dto';
import { FindCompanyPaymentsQueryDto } from 'src/company-payment/dto/find-company-payments-query.dto';
import { CompanyInvoiceService } from 'src/company-invoice/company-invoice.service';
import { FindCompanyInvoicesQueryDto } from 'src/company-invoice/dto/find-company-invoices-query.dto';
import { CompanyStockService } from 'src/company-stock/company-stock.service';
import { TimeTrackingService } from 'src/time-tracking/time-tracking.service';
import { CompanyMemberService } from 'src/company-member/company-member.service';
import { AppSettingService } from 'src/app-setting/app-setting.service';
import { GoogleService } from 'src/google/google.service';
import { NodeDeps } from '../nodes/nodeTypes';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import {
  AI_NOT_CONFIGURED,
  AiError,
  callAnthropic,
} from '../helpers/ai/callAnthropic';
import { triggerOf } from '../helpers/parseGraph';
import { graphOf } from '../helpers/workflowView';
import { WORKFLOW_TIME_ZONE } from '../helpers/schedule/lisbonParts';

/** O máximo de linhas do saldo do stock que um passo lê. */
const STOCK_ROWS = 200;

/**
 * O que os passos usam fora do workflow, montado uma vez com os serviços dos outros
 * módulos: as tarefas dos projetos, os avisos, os pagamentos, as faturas, o stock, o banco
 * de horas, os próximos pagamentos, as contas Google (Gmail, Drive, Tasks) e a IA (a chave da Anthropic de
 * Definições → APIs). Os serviços veem as permissões de quem guardou o passo (`actorId`),
 * como se fosse ele a pedir; os nós nunca vão à base diretamente.
 */
@Injectable()
export class WorkflowNodeDepsService {
  readonly deps: NodeDeps;

  constructor(
    repository: PrismaWorkflowRepository,
    tasks: ProjectTaskService,
    companyRepository: PrismaCompanyRepository,
    notifications: NotificationService,
    payments: CompanyPaymentService,
    invoices: CompanyInvoiceService,
    stock: CompanyStockService,
    timeTracking: TimeTrackingService,
    members: CompanyMemberService,
    appSettings: AppSettingService,
    google: GoogleService,
  ) {
    this.deps = {
      tasks,
      findProject: (projectId) => repository.findProjectBasic(projectId),

      tasksInState: async (projectId, stateId, take) => {
        const { rows, total } = await repository.findTasksInState(
          projectId,
          stateId,
          take,
        );
        return {
          total,
          rows: rows.map((task) => ({
            id: task.id,
            key: `${task.project.identifier}-${task.number}`,
            title: task.title,
            description: task.description,
            priority: task.priority,
            labels: task.labels,
            stateId: task.stateId,
            externalId: task.externalId,
            externalUrl: task.externalUrl,
          })),
        };
      },

      notify: async (input) => {
        const company = await companyRepository.findById(input.companyId);
        if (!company) return { sent: 0 };
        const userIds = new Set(
          await repository.findMemberUserIds(input.companyId, input.memberIds),
        );
        if (input.includeOwner) userIds.add(company.createdById);
        if (!userIds.size) return { sent: 0 };
        const workflow = await repository.findWorkflow(input.workflowId);
        await notifications.send(
          [...userIds],
          'workflow_notify',
          {
            title: input.title,
            body: input.body,
            workflowId: input.workflowId,
            workflowName: workflow?.name ?? '',
            companyId: company.id,
            companyName: company.name,
          },
          `/Companies/${company.slug}/workflows/w/${input.workflowId}`,
        );
        return { sent: userIds.size };
      },

      company: {
        listPayments: async (actorId, companyId, query) => {
          const page = await payments.findAll(actorId, companyId, {
            skip: 0,
            ...query,
          } as FindCompanyPaymentsQueryDto);
          return { rows: page.items, total: page.total };
        },
        createDraftPayment: async (actorId, companyId, input) => {
          const reference =
            typeof input.reference === 'string' ? input.reference : '';
          const existing = reference
            ? await repository.findPaymentByReference(companyId, reference)
            : null;
          if (existing) return { id: existing.id, created: false };
          const payment = (await payments.create(
            actorId,
            companyId,
            input as unknown as CreateCompanyPaymentDto,
          )) as { id: string };
          return { id: payment.id, created: true };
        },
        listInvoices: async (actorId, companyId, query) => {
          const page = await invoices.findAll(actorId, companyId, {
            skip: 0,
            ...query,
          } as FindCompanyInvoicesQueryDto);
          return { rows: page.items, total: page.total };
        },
        stockBalance: async (actorId, companyId, asOf) => {
          const page = await stock.findBalance(
            actorId,
            companyId,
            { skip: 0, take: STOCK_ROWS },
            asOf,
          );
          return page.items;
        },
        timeTrackingPending: (actorId, companyId) =>
          timeTracking.pending(actorId, companyId, WORKFLOW_TIME_ZONE),
        upcomingPayments: (actorId, companyId, months) =>
          members.findUpcoming(actorId, companyId, { months }),
      },

      ai: {
        complete: async (input) => {
          let config: { url: string; key: string };
          try {
            config = await appSettings.apiConfig('anthropic');
          } catch {
            throw new AiError(
              AI_NOT_CONFIGURED,
              'A chave da Anthropic ainda não está em Definições → APIs',
            );
          }
          return callAnthropic(config, input);
        },
      },

      workflows: {
        findWorkflow: async (id) => {
          const workflow = await repository.findWorkflow(id);
          if (!workflow) return null;
          return {
            id: workflow.id,
            companyId: workflow.companyId,
            name: workflow.name,
            triggerType: triggerOf(graphOf(workflow))?.type ?? null,
          };
        },
      },

      google: {
        accessToken: (companyId, connectionId, kind) =>
          google.accessToken(companyId, connectionId, kind),
        runRules: (companyId, connectionId, scope, signal) =>
          google.runRulesOf(companyId, connectionId, scope, signal),
      },
    };
  }
}
