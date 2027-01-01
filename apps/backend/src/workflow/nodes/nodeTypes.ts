import { WorkflowGraph, WorkflowNode } from '../workflow.types';

/**
 * Os tipos de campo da configuração de um nó. O painel do ecrã desenha cada um à sua
 * maneira: `project` e `state` são listas que vêm das opções da empresa
 * (`GET /company/:id/workflows/options`); `labels` é uma lista de textos.
 */
export type ConfigFieldKind =
  | 'text'
  | 'textarea'
  | 'select'
  | 'project'
  | 'state'
  | 'labels'
  | 'priority'
  | 'number'
  | 'boolean'
  | 'json'
  /** `{ amount, unit: 'seconds'|'minutes'|'hours'|'days' }`. */
  | 'duration'
  /** Lista de horas `HH:MM`. */
  | 'times'
  /** Lista de dias da semana, 0 = segunda … 6 = domingo. */
  | 'days'
  /** Uma expressão cron de 5 campos (minuto hora dia mês dia-da-semana). */
  | 'cron'
  /** Lista de `{ key, value }` (o valor aceita fichas). */
  | 'fields'
  /** `{ match: 'all'|'any', rules: [{ left, operator, right }] }`. */
  | 'rules'
  /** Lista de `{ port, match, rules }`: cada caso é uma porta. */
  | 'cases'
  /** Um workflow da empresa (o id). */
  | 'workflow'
  /** Lista de ids de membros da empresa (`CompanyMember`). */
  | 'users'
  /** O modelo da IA. */
  | 'model'
  /** Lista de textos (as categorias de uma classificação). */
  | 'categories'
  /** Uma conta Google da empresa (Apps ligadas), da app `googleKind`. */
  | 'googleAccount';

export interface ConfigField {
  key: string;
  kind: ConfigFieldKind;
  /** Sem ele o workflow não se liga (guardar deixa). */
  required?: boolean;
  /** Os valores de um `select`. */
  options?: string[];
  /** Aceita fichas `{{issue.title}}`. */
  template?: boolean;
  /** O valor de um nó novo. */
  default?: unknown;
  /** Num `state`: o campo do projeto de onde vêm as colunas. */
  dependsOn?: string;
  maxLength?: number;
  /** Num `number`: os limites. */
  min?: number;
  max?: number;
  /** Só se mostra (e só se valida) quando o campo `key` tem um destes valores. */
  showIf?: { key: string; equals: unknown[] };
  /** Num `googleAccount`: a app das contas que se escolhem. */
  googleKind?: 'gmail' | 'drive' | 'tasks';
}

/** Os grupos da paleta. */
export type NodeCategory =
  | 'trigger'
  | 'flow'
  | 'company'
  | 'projects'
  | 'ai'
  | 'gmail'
  | 'drive'
  | 'tasks';

/** A app de onde vem um nó (o ícone na paleta). */
export type NodeApp =
  | 'core'
  | 'company'
  | 'projects'
  | 'ai'
  | 'gmail'
  | 'drive'
  | 'tasks';

/**
 * O que um gatilho espera: à mão, um horário, um intervalo, uma
 * coluna de um projeto, ser chamado por outro workflow ou a falha de outro.
 */
export type TriggerKind =
  | 'manual'
  | 'schedule'
  | 'interval'
  | 'column'
  | 'subworkflow'
  | 'error'
  /** Um email novo numa conta Gmail da empresa. */
  | 'gmail';

/** O que as ações dos projetos usam (o `ProjectTaskService`, sem pessoa nem pedido HTTP). */
export interface ProjectTasks {
  createTaskFromAutomation(input: {
    projectId: string;
    stateId?: string | null;
    title: string;
    description?: string;
    priority?: string;
    labels?: string[];
    source: 'workflow' | 'github';
    externalId?: string | null;
    externalUrl?: string | null;
  }): Promise<{ id: string; key: string; title: string; created: boolean }>;
  moveTaskByExternalId(
    projectId: string,
    externalId: string,
    stateId: string,
    actor?: 'workflow' | 'github',
  ): Promise<unknown>;
  /** Com `externalKey` o mesmo comentário não entra duas vezes (um conflito P2002). */
  addAutomationComment(
    taskId: string,
    author: 'workflow' | 'github',
    body: string,
    externalKey?: string | null,
  ): Promise<unknown>;
  findTaskByExternalId(
    projectId: string,
    externalId: string,
  ): Promise<{ id: string } | null>;
}

/** Uma tarefa como os nós a dão (`project.next_from_column`). */
export interface TaskSummary {
  id: string;
  key: string;
  title: string;
  description: string;
  priority: string;
  labels: string[];
  stateId: string;
  externalId: string | null;
  externalUrl: string | null;
}

/** O que os nós da empresa leem e escrevem, sempre com as permissões de `actorId`. */
export interface CompanyActions {
  listPayments(
    actorId: string,
    companyId: string,
    query: Record<string, unknown>,
  ): Promise<{ rows: unknown[]; total: number }>;
  /** Um pagamento em rascunho; com a mesma `reference` não se cria outro (devolve o que há). */
  createDraftPayment(
    actorId: string,
    companyId: string,
    input: Record<string, unknown>,
  ): Promise<{ id: string; created: boolean }>;
  listInvoices(
    actorId: string,
    companyId: string,
    query: Record<string, unknown>,
  ): Promise<{ rows: unknown[]; total: number }>;
  stockBalance(
    actorId: string,
    companyId: string,
    asOf: string | undefined,
  ): Promise<unknown[]>;
  timeTrackingPending(actorId: string, companyId: string): Promise<unknown>;
  upcomingPayments(
    actorId: string,
    companyId: string,
    months: number,
  ): Promise<unknown>;
}

/** A IA rápida (a Messages API da Anthropic). */
export interface AiClient {
  complete(input: {
    model: string;
    system?: string;
    prompt: string;
    maxTokens: number;
    signal: AbortSignal;
  }): Promise<{
    text: string;
    model: string;
    usage: { inputTokens: number; outputTokens: number };
  }>;
}

/** Os workflows da empresa que um passo pode chamar (um subworkflow). */
export interface WorkflowLookup {
  findWorkflow(id: string): Promise<{
    id: string;
    companyId: string;
    name: string;
    triggerType: string | null;
  } | null>;
}

/** As contas Google da empresa (Apps ligadas): um token válido e as regras do Gmail. */
export interface GoogleActions {
  accessToken(
    companyId: string,
    connectionId: string,
    kind: 'gmail' | 'drive' | 'tasks',
  ): Promise<string>;
  runRules(
    companyId: string,
    connectionId: string,
    scope: 'inbox' | 'all',
    signal: AbortSignal,
  ): Promise<unknown>;
}

export interface NodeDeps {
  tasks: ProjectTasks;
  /** A empresa e o arquivo de um projeto (para não escrever fora da empresa do workflow). */
  findProject(
    projectId: string,
  ): Promise<{ companyId: string; archivedAt: Date | null } | null>;
  /** As tarefas de uma coluna, das de cima para baixo (`take` no máximo). */
  tasksInState?(
    projectId: string,
    stateId: string,
    take: number,
  ): Promise<{ rows: TaskSummary[]; total: number }>;
  /** Avisa membros da empresa (os com conta) e, opcional, o dono: `workflow_notify`. */
  notify?(input: {
    companyId: string;
    workflowId: string;
    memberIds: string[];
    includeOwner: boolean;
    title: string;
    body: string;
  }): Promise<{ sent: number }>;
  company?: CompanyActions;
  ai?: AiClient;
  workflows?: WorkflowLookup;
  google?: GoogleActions;
}

/** O que um nó recebe ao correr. */
export interface NodeContext {
  node: WorkflowNode;
  config: Record<string, unknown>;
  /** O que o gatilho trouxe (`item`, `task`, `externalId`) e o que cada nó deu (pelo id). */
  data: Record<string, unknown>;
  /** Troca as fichas `{{…}}` pelos valores de `data`. */
  render(template: unknown): string;
  companyId: string;
  workflowId: string;
  runId: string;
  /** A primeira execução (uma repetição usa a que repete): as chaves das ações vêm dela. */
  originRunId: string;
  /** Aborta quando o passo passa do tempo: ver antes de escrever (`throwIfAborted`). */
  signal: AbortSignal;
  deps: NodeDeps;
  /** Com que conta o passo lê e escreve: quem o guardou (numa simulação, quem simula). */
  actorId: string;
  /** Numa simulação (nada se escreve; os nós com `sideEffects` nem correm). */
  simulate: boolean;
  /** Os workflows por onde esta execução veio (um subworkflow guarda quem o chamou). */
  callChain: string[];
  /** O desenho da execução (a junção vê os passos de onde chegou). */
  graph: WorkflowGraph;
}

export interface NodeResult {
  /** A porta por onde segue (por omissão a primeira do nó). */
  port?: string;
  output: Record<string, unknown>;
  /** Espera até esta hora antes de seguir (o «Esperar»; sobrevive a um reinício). */
  waitUntil?: Date;
  /**
   * Acaba a execução aqui (o «Finalizar»): bem, mal (com a mensagem) ou a correr o
   * workflow outra vez de novo (`restart`, até ao `maxRestarts` das definições).
   */
  stop?: { status: 'succeeded' | 'failed' | 'restart'; message: string };
  /** Uma execução de dentro por item, pelo ramo `item`, e espera por todas (o «Para cada»). */
  children?: { items: unknown[] };
  /** Corre outro workflow da empresa com estes dados e, com `wait`, espera pelo resultado. */
  subworkflow?: {
    workflowId: string;
    data: Record<string, unknown>;
    wait: boolean;
  };
}

/**
 * Um tipo de nó. Cada um num ficheiro desta pasta e no `nodeRegistry`: uma app nova
 * junta os seus nós sem mexer no motor.
 */
export interface NodeDefinition {
  type: string;
  category: NodeCategory;
  /** A app de onde vem (o ícone na paleta). */
  app: NodeApp;
  /** As portas de saída, sem a de erro (que todos os nós menos os gatilhos têm). */
  ports: string[];
  /**
   * A chave da configuração cuja lista dá portas a mais (o `switch`, a classificação):
   * cada elemento (um texto, ou `{ port }`) é uma porta, além das de `ports`.
   */
  portsFrom?: string;
  trigger?: TriggerKind;
  config: ConfigField[];
  /** Escreve fora do workflow (cria, muda, avisa): numa simulação não corre. */
  sideEffects?: boolean;
  /** Os módulos da empresa que tem de ter ligados (além do `workflows`). */
  modules?: string[];
  /** As permissões da empresa de que quem o guarda precisa (basta uma). */
  permissions?: string[];
  /** O tempo máximo do passo (por omissão 60 s; o `timeoutSeconds` do passo encurta-o). */
  timeoutMs?: number;
  /** O que se valida além dos campos (ex.: uma expressão regular inválida). */
  validate?(config: Record<string, unknown>): string[];
  run(ctx: NodeContext): Promise<NodeResult>;
}
