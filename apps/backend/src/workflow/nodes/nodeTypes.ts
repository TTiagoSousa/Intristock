import { WorkflowNode } from '../workflow.types';

/**
 * Os tipos de campo da configuração de um nó. O painel do ecrã desenha cada um à sua
 * maneira: `repository`, `project` e `state` são listas que vêm das opções da empresa
 * (`GET /company/:id/workflows/options`); `labels` é uma lista de textos.
 */
export type ConfigFieldKind =
  | 'text'
  | 'textarea'
  | 'select'
  | 'repository'
  | 'project'
  | 'state'
  | 'labels'
  | 'priority';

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
}

/** Os grupos da paleta. */
export type NodeCategory = 'trigger' | 'logic' | 'project';

/** O que um gatilho espera: à mão ou as voltas ao GitHub. */
export type TriggerKind = 'manual' | 'github_issue' | 'github_pr';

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

export interface NodeDeps {
  tasks: ProjectTasks;
  /** A empresa e o arquivo de um projeto (para não escrever fora da empresa do workflow). */
  findProject(
    projectId: string,
  ): Promise<{ companyId: string; archivedAt: Date | null } | null>;
}

/** O que um nó recebe ao correr. */
export interface NodeContext {
  node: WorkflowNode;
  config: Record<string, unknown>;
  /** O que o gatilho trouxe (`issue`, `pr`, `item`, `repository`, `externalId`, `legacyExternalId`) e o que cada nó deu (pelo id). */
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
}

export interface NodeResult {
  /** A porta por onde segue (por omissão a primeira do nó). */
  port?: string;
  output: Record<string, unknown>;
}

/**
 * Um tipo de nó. Cada um num ficheiro desta pasta e no `nodeRegistry`: uma app nova
 * junta os seus nós sem mexer no motor.
 */
export interface NodeDefinition {
  type: string;
  category: NodeCategory;
  /** A app de onde vem (o ícone na paleta). */
  app: 'core' | 'github' | 'projects';
  /** As portas de saída, sem a de erro (que todos os nós menos os gatilhos têm). */
  ports: string[];
  trigger?: TriggerKind;
  config: ConfigField[];
  /** O que se valida além dos campos (ex.: uma expressão regular inválida). */
  validate?(config: Record<string, unknown>): string[];
  run(ctx: NodeContext): Promise<NodeResult>;
}
