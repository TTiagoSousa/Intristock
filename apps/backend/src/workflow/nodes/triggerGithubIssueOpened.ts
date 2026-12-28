import { NodeDefinition } from './nodeTypes';
import { cleanLabels } from '../helpers/cleanLabels';

/**
 * Uma issue nova num repositório vigiado (as voltas do `WorkflowPollerService`, no
 * intervalo da ligação). Com `label`, só as que a têm (sem contar maiúsculas). Dá a
 * issue em `issue` (e em `item`), o repositório e o `externalId` `issue:<id do
 * repositório no GitHub>:<número>` (e o antigo, `issue:<dono/repo>:<número>`, em `legacyExternalId`).
 */
export const triggerGithubIssueOpened: NodeDefinition = {
  type: 'trigger.github.issue_opened',
  category: 'trigger',
  app: 'github',
  modules: ['software'],
  ports: ['out'],
  trigger: 'github_issue',
  config: [
    { key: 'repositoryId', kind: 'repository', required: true },
    { key: 'labels', kind: 'labels', default: [] },
  ],
  validate: (config) =>
    cleanLabels(config.labels).length > 20 ? ['labels'] : [],
  run: (ctx) => Promise.resolve({ output: { ...ctx.data } }),
};
