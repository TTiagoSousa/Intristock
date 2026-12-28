import { cleanLabels } from '../helpers/cleanLabels';
import { configNumber, configText } from './nodeConfig';
import { ConfigField, NodeContext, NodeDefinition } from './nodeTypes';

/** O que cada operação lê da configuração (com as fichas trocadas). */
export type GithubParams = (ctx: NodeContext) => Record<string, unknown>;

/** O número de uma issue ou PR (`#12` também serve). */
export function issueNumberOf(ctx: NodeContext): number {
  const number = Number(configText(ctx, 'number', 20).replace(/^#/, ''));
  if (!Number.isInteger(number) || number < 1)
    throw new Error('O número da issue não é um número');
  return number;
}

export const takeOf = (ctx: NodeContext) =>
  configNumber(ctx, 'take', 20, 1, 100);
export const labelsOf = (ctx: NodeContext) => cleanLabels(ctx.config.labels);

/**
 * Um passo do GitHub: corre `operation` (`githubOperation` no software) num repositório
 * ligado da empresa, pela chave da ligação. Os que escrevem (`write`) precisam de uma
 * chave que escreva nas issues (`canWriteIssues`) e de `software.edit` a quem os guarda.
 */
export function githubNode(input: {
  type: string;
  operation: string;
  write: boolean;
  config: ConfigField[];
  params: GithubParams;
}): NodeDefinition {
  return {
    type: input.type,
    category: 'github',
    app: 'github',
    ports: ['out'],
    modules: ['software'],
    sideEffects: input.write,
    permissions: [input.write ? 'software.edit' : 'software.view'],
    config: [
      { key: 'repositoryId', kind: 'githubRepo', required: true },
      ...input.config,
    ],
    run: async (ctx) => {
      if (!ctx.deps.github) throw new Error('O GitHub não está disponível');
      const repositoryId =
        typeof ctx.config.repositoryId === 'string'
          ? ctx.config.repositoryId
          : '';
      if (!repositoryId) throw new Error('Falta escolher o repositório');
      const params = {
        ...input.params(ctx),
        // A marca das escritas: uma repetição do passo não cria outra issue nem outro comentário
        marker: `intristock-wf:${ctx.originRunId}:${ctx.node.id}`,
      };
      if (input.write) ctx.signal.throwIfAborted();
      const output = await ctx.deps.github(
        ctx.companyId,
        repositoryId,
        input.operation,
        params,
      );
      return { output };
    },
  };
}
