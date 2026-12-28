import { WorkflowEdge, WorkflowNode } from '../workflow.types';

export interface WorkflowTemplate {
  key: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

const node = (
  id: string,
  type: string,
  name: string,
  x: number,
  config: Record<string, unknown>,
  y = 0,
): WorkflowNode => ({ id, type, name, x, y, config });

const edge = (from: string, to: string, port = 'out'): WorkflowEdge => ({
  id: `${from}-${port}-${to}`,
  from,
  port,
  to,
});

const notify = (x: number, title: string, body: string, y = 0) =>
  node(
    'notify',
    'company.notify',
    'Avisar',
    x,
    {
      users: [],
      includeOwner: true,
      title,
      body,
    },
    y,
  );

/**
 * Os modelos, como no MyHomeLab: workflows prontos a criar com o que uma empresa usa
 * (faturas, pagamentos, banco de horas, GitHub). Criam-se sempre desligados; os campos
 * que dependem da empresa (o repositório, o projeto) ficam por escolher e o editor
 * marca-os. Os nomes e as descrições estão no ecrã (`workflows.templates.<key>`).
 */
export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    key: 'overdueInvoices',
    nodes: [
      node('trigger', 'trigger.schedule', 'Dias úteis às 09:00', 0, {
        mode: 'weekly',
        days: [0, 1, 2, 3, 4],
        times: ['09:00'],
      }),
      node('invoices', 'company.list_invoices', 'Faturas em atraso', 280, {
        direction: '',
        openOnly: true,
        overdue: true,
        take: 50,
      }),
      node('check', 'flow.if', 'Há alguma?', 560, {
        rules: {
          match: 'all',
          rules: [{ left: '{{invoices.count}}', operator: 'gt', right: '0' }],
        },
      }),
      notify(
        840,
        '{{invoices.count}} faturas em atraso',
        'Total em atraso: {{invoices.total}}',
        -60,
      ),
    ],
    edges: [
      edge('trigger', 'invoices'),
      edge('invoices', 'check'),
      edge('check', 'notify', 'yes'),
    ],
  },
  {
    key: 'upcomingPayments',
    nodes: [
      node('trigger', 'trigger.schedule', 'Segunda às 08:30', 0, {
        mode: 'weekly',
        days: [0],
        times: ['08:30'],
      }),
      node(
        'upcoming',
        'company.upcoming_payments',
        'Próximos pagamentos',
        280,
        {
          months: 1,
        },
      ),
      node('check', 'flow.if', 'Há algum?', 560, {
        rules: {
          match: 'all',
          rules: [
            { left: '{{upcoming.upcoming}}', operator: 'not_empty', right: '' },
          ],
        },
      }),
      notify(
        840,
        'Pagamentos deste mês',
        'Há salários e recibos por pagar este mês. Vê os Próximos pagamentos.',
        -60,
      ),
    ],
    edges: [
      edge('trigger', 'upcoming'),
      edge('upcoming', 'check'),
      edge('check', 'notify', 'yes'),
    ],
  },
  {
    key: 'timeTrackingPending',
    nodes: [
      node('trigger', 'trigger.schedule', 'Sexta às 17:00', 0, {
        mode: 'weekly',
        days: [4],
        times: ['17:00'],
      }),
      node(
        'pending',
        'company.time_tracking_pending',
        'Horas por pagar',
        280,
        {},
      ),
      node('check', 'flow.if', 'Há alguma?', 560, {
        rules: {
          match: 'all',
          rules: [
            { left: '{{pending.pending}}', operator: 'not_empty', right: '' },
          ],
        },
      }),
      notify(
        840,
        'Banco de horas por acertar',
        'Há horas por receber dos clientes ou por pagar às pessoas.',
        -60,
      ),
    ],
    edges: [
      edge('trigger', 'pending'),
      edge('pending', 'check'),
      edge('check', 'notify', 'yes'),
    ],
  },
  {
    key: 'githubIssuesToTasks',
    nodes: [
      node(
        'trigger',
        'trigger.github.issue_opened',
        'Issue nova no GitHub',
        0,
        {
          repositoryId: '',
          labels: [],
        },
      ),
      node('task', 'project.create_task', 'Tarefa no quadro', 280, {
        projectId: '',
        stateId: '',
        priority: 'none',
        labels: [],
        title: '{{item.title}}',
        description: '{{item.url}}\n\n{{item.body}}',
      }),
    ],
    edges: [edge('trigger', 'task')],
  },
];
