import { NodeDefinition } from './nodeTypes';

/**
 * Um pull request novo num repositório vigiado. Dá o PR em `pr` (e em `item`), o
 * repositório e o `externalId` `pr:<id do repositório no GitHub>:<número>` (o antigo em
 * `legacyExternalId`).
 */
export const triggerGithubPrOpened: NodeDefinition = {
  type: 'trigger.github.pr_opened',
  category: 'trigger',
  app: 'github',
  modules: ['software'],
  ports: ['out'],
  trigger: 'github_pr',
  config: [
    { key: 'repositoryId', kind: 'repository', required: true },
    { key: 'labels', kind: 'labels', default: [] },
  ],
  run: (ctx) => Promise.resolve({ output: { ...ctx.data } }),
};
