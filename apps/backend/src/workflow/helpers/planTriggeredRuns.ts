import { CompanyWorkflow } from 'src/generated/prisma/client/client';
import { NewRun } from '../repositories/workflow-repository';
import { WorkflowGraph } from '../workflow.types';
import { buildRun } from './buildRun';
import { cleanLabels } from './cleanLabels';
import { triggerOf } from './parseGraph';
import {
  dedupeTriggerItems,
  freshTriggerState,
  GithubTriggerState,
  readTriggerState,
} from './triggerDedupe';

export interface PolledItem {
  id: number;
  number: number;
  title: string;
  body: string;
  url: string;
  state: string;
  author: string | null;
  labels: string[];
  createdAt: Date;
  draft?: boolean;
}

export interface PolledRepository {
  id: string;
  /** O id no GitHub: não muda quando o repositório muda de nome ou de dono. */
  githubId: number;
  fullName: string;
  htmlUrl: string;
}

/**
 * O id da origem de uma issue ou de um PR: `issue:<githubId>:<número>`. O antigo, com o
 * nome (`issue:<dono/repo>:<número>`), vai em `legacyExternalId` para as tarefas de antes.
 */
export const triggerExternalId = (
  kind: 'issue' | 'pr',
  githubId: number,
  number: number,
) => `${kind}:${githubId}:${number}`;

export const legacyTriggerExternalId = (
  kind: 'issue' | 'pr',
  fullName: string,
  number: number,
) => `${kind}:${fullName}:${number}`;

/**
 * O que uma volta do GitHub faz num workflow: os itens que ainda não viu (os outros já
 * dispararam ou são de antes de ligar), os que passam o filtro das etiquetas viram uma
 * execução cada, e o estado novo. Sem estado (acabou de ligar), começa de agora e não
 * dispara nada. `changed` diz se há alguma coisa a gravar.
 */
export function planTriggeredRuns(
  workflow: Pick<CompanyWorkflow, 'id' | 'companyId' | 'triggerState'>,
  graph: WorkflowGraph,
  kind: 'issue' | 'pr',
  repository: PolledRepository,
  items: PolledItem[],
  now = new Date(),
): { runs: NewRun[]; state: GithubTriggerState; changed: boolean } {
  const saved = readTriggerState(workflow.triggerState, repository.id);
  if (!saved)
    return {
      runs: [],
      state: freshTriggerState(repository.id, now),
      changed: true,
    };
  const { fresh, state } = dedupeTriggerItems(saved, items);
  const wanted = cleanLabels(triggerOf(graph)?.config.labels).map((label) =>
    label.toLowerCase(),
  );
  const runs = fresh
    .filter(
      (item) =>
        !wanted.length ||
        item.labels.some((label) => wanted.includes(label.toLowerCase())),
    )
    .map((item) => {
      const serial = { ...item, createdAt: item.createdAt.toISOString() };
      return buildRun(
        workflow,
        graph,
        'github',
        {
          trigger: kind === 'issue' ? 'github_issue' : 'github_pr',
          repository: {
            id: repository.id,
            fullName: repository.fullName,
            url: repository.htmlUrl,
          },
          item: serial,
          [kind]: serial,
          externalId: triggerExternalId(kind, repository.githubId, item.number),
          legacyExternalId: legacyTriggerExternalId(
            kind,
            repository.fullName,
            item.number,
          ),
        },
        null,
        now,
      );
    });
  return { runs, state, changed: fresh.length > 0 };
}
