import { ERROR_PORT } from '../workflow.types';
import { dynamicPorts } from '../helpers/dynamicPorts';
import { COMMON_FIELDS } from './nodeConfig';
import { ConfigField, NodeDefinition } from './nodeTypes';
import { triggerManual } from './triggerManual';
import { triggerSchedule } from './triggerSchedule';
import { triggerInterval } from './triggerInterval';
import { triggerSubworkflow } from './triggerSubworkflow';
import { triggerError } from './triggerError';
import { triggerColumn } from './triggerColumn';
import { triggerGithubIssueOpened } from './triggerGithubIssueOpened';
import { triggerGithubPrOpened } from './triggerGithubPrOpened';
import { condition } from './condition';
import { flowIf } from './flowIf';
import { flowSwitch } from './flowSwitch';
import { flowFilter } from './flowFilter';
import { flowForEach } from './flowForEach';
import { flowMerge } from './flowMerge';
import { flowSet } from './flowSet';
import { flowWait } from './flowWait';
import { flowStop } from './flowStop';
import { flowSubworkflow } from './flowSubworkflow';
import { companyNotify } from './companyNotify';
import { companyLog } from './companyLog';
import { companyListPayments } from './companyListPayments';
import { companyCreateDraftPayment } from './companyCreateDraftPayment';
import { companyListInvoices } from './companyListInvoices';
import { companyStockBalance } from './companyStockBalance';
import { companyTimeTrackingPending } from './companyTimeTrackingPending';
import { companyUpcomingPayments } from './companyUpcomingPayments';
import { projectCreateTask } from './projectCreateTask';
import { projectMoveTask } from './projectMoveTask';
import { projectComment } from './projectComment';
import { projectNextFromColumn } from './projectNextFromColumn';
import { projectHasMoreInColumn } from './projectHasMoreInColumn';
import { githubIssuesList } from './githubIssuesList';
import { githubIssueGet } from './githubIssueGet';
import { githubIssueCreate } from './githubIssueCreate';
import { githubIssueComment } from './githubIssueComment';
import { githubIssueClose } from './githubIssueClose';
import { githubIssueReopen } from './githubIssueReopen';
import { githubPullsList } from './githubPullsList';
import { githubRunsList } from './githubRunsList';
import { aiText } from './aiText';
import { aiClassify } from './aiClassify';
import { aiExtract } from './aiExtract';

/**
 * Todos os tipos de nó. Uma app nova junta aqui os seus (cada um num ficheiro, com o
 * tipo, a categoria, as portas, os campos e o `run`); a paleta do ecrã lê esta lista em
 * `GET /company/:id/workflows/nodes`.
 */
export const NODE_DEFINITIONS: NodeDefinition[] = [
  triggerManual,
  triggerSchedule,
  triggerInterval,
  triggerColumn,
  triggerGithubIssueOpened,
  triggerGithubPrOpened,
  triggerSubworkflow,
  triggerError,
  condition,
  flowIf,
  flowSwitch,
  flowFilter,
  flowForEach,
  flowMerge,
  flowSet,
  flowWait,
  flowSubworkflow,
  flowStop,
  companyNotify,
  companyLog,
  companyListPayments,
  companyCreateDraftPayment,
  companyListInvoices,
  companyStockBalance,
  companyTimeTrackingPending,
  companyUpcomingPayments,
  projectCreateTask,
  projectMoveTask,
  projectComment,
  projectNextFromColumn,
  projectHasMoreInColumn,
  githubIssuesList,
  githubIssueGet,
  githubIssueCreate,
  githubIssueComment,
  githubIssueClose,
  githubIssueReopen,
  githubPullsList,
  githubRunsList,
  aiText,
  aiClassify,
  aiExtract,
];

const BY_TYPE = new Map(NODE_DEFINITIONS.map((node) => [node.type, node]));

export const nodeDefinition = (type: string): NodeDefinition | undefined =>
  BY_TYPE.get(type);

export const isTriggerType = (type: string) =>
  BY_TYPE.get(type)?.category === 'trigger';

/** Os campos de um tipo como o ecrã os desenha: os dele e, menos nos gatilhos, os comuns. */
export function fieldsOf(definition: NodeDefinition): ConfigField[] {
  return definition.category === 'trigger'
    ? definition.config
    : [...definition.config, ...COMMON_FIELDS];
}

/**
 * As portas por onde um nó pode ligar: as do tipo, as que a configuração dá (os casos de
 * um `switch`, as categorias de uma classificação) e a de erro, menos nos gatilhos.
 */
export function portsOf(
  type: string,
  config: Record<string, unknown> = {},
): string[] {
  const definition = BY_TYPE.get(type);
  if (!definition) return [];
  const ports = [
    ...dynamicPorts(config, definition.portsFrom),
    ...definition.ports,
  ];
  return definition.category === 'trigger' ? ports : [...ports, ERROR_PORT];
}

/** O registo como vai para o ecrã (sem o `run`). */
/**
 * Os tipos que o editor mostra. Os passos de IA ficam de fora enquanto a instalação não
 * tiver um cliente de IA (`deps.ai`): sem ele falhavam sempre.
 */
export function registryView(aiAvailable = false) {
  return NODE_DEFINITIONS.filter((node) => aiAvailable || node.app !== 'ai').map((node) => ({
    type: node.type,
    category: node.category,
    app: node.app,
    ports: node.ports,
    ...(node.portsFrom ? { portsFrom: node.portsFrom } : {}),
    errorPort: node.category !== 'trigger',
    trigger: node.trigger ?? null,
    sideEffects: node.sideEffects ?? false,
    config: fieldsOf(node),
  }));
}
