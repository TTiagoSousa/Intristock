import { NodeContext } from './nodeTypes';

/**
 * O projeto de uma ação, visto outra vez ao correr: tem de ser da empresa do
 * workflow e não estar arquivado (o desenho também se valida ao guardar e ao ligar).
 */
export async function projectOfWorkflow(ctx: NodeContext): Promise<string> {
  const projectId =
    typeof ctx.config.projectId === 'string' ? ctx.config.projectId : '';
  if (!projectId) throw new Error('Falta escolher o projeto');
  const project = await ctx.deps.findProject(projectId);
  if (!project || project.companyId !== ctx.companyId)
    throw new Error('O projeto já não existe nesta empresa');
  if (project.archivedAt) throw new Error('O projeto está arquivado');
  return projectId;
}

/** O id da tarefa na origem: o escrito no nó, senão o do gatilho (`issue:<githubId>:<n>`). */
export function externalIdOf(ctx: NodeContext): string | null {
  const written = ctx.render(ctx.config.externalId).trim();
  if (written) return written.slice(0, 300);
  return typeof ctx.data.externalId === 'string' ? ctx.data.externalId : null;
}

/**
 * Os ids com que se procura a tarefa: o de agora e, vindo do gatilho, o antigo
 * (`issue:<dono/repo>:<n>`, de antes de o id ser o do GitHub), para as tarefas de antes.
 */
export function externalIdsOf(ctx: NodeContext): string[] {
  const id = externalIdOf(ctx);
  if (!id) return [];
  const legacy = ctx.data.legacyExternalId;
  return id === ctx.data.externalId &&
    typeof legacy === 'string' &&
    legacy !== id
    ? [id, legacy]
    : [id];
}

/** A tarefa com um destes ids no projeto, e o id com que se achou. */
export async function findTaskByExternalIds(
  ctx: NodeContext,
  projectId: string,
  ids: string[],
): Promise<{ task: { id: string }; externalId: string } | null> {
  for (const externalId of ids) {
    const task = await ctx.deps.tasks.findTaskByExternalId(
      projectId,
      externalId,
    );
    if (task) return { task, externalId };
  }
  return null;
}
