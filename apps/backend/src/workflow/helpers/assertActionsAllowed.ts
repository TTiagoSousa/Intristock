import { BadRequestException } from '@nestjs/common';
import { assertProjectAccess } from 'src/company-project/helpers/assertProjectAccess';
import { isCompanyPermission } from 'src/company/permissions/companyPermissions';
import { fieldsOf, nodeDefinition } from '../nodes/nodeRegistry';
import { companyPermissionsOf } from './companyPermissionsOf';
import { WorkflowGraph } from '../workflow.types';
import { nodeChanged } from './nodeAuthors';
import { nodeProblems } from './parseGraph';
import { WorkflowDeps } from './workflowDeps';

const text = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

/**
 * Ao guardar e ao ligar: o que os passos fazem tem de ser permitido a quem guarda. Um
 * projeto tem de ser desta empresa, não estar arquivado e quem guarda tem de ser pelo
 * menos `member` dele (o `assertProjectAccess` dos projetos); a coluna tem de ser do
 * projeto; o repositório de um gatilho tem de ser desta empresa. Com `strict` (ligar, ou
 * guardar um workflow ligado) os campos obrigatórios têm de estar todos e o repositório
 * tem de estar a ser vigiado numa ligação ativa. Com `previous` (o desenho guardado) só se
 * veem os passos novos ou mudados: um editor sem acesso a um projeto guarda o resto, e
 * esses passos continuam a correr pelo acesso de quem os guardou (visto outra vez ao
 * correr, `RunGate.authorBlock`). Também: quem guarda tem de ter as permissões que o passo
 * pede (ex. `payments.create` para criar um rascunho); um repositório de um passo do
 * GitHub tem de ser desta empresa (e, nos que escrevem, a chave tem de poder escrever nas
 * issues); um workflow chamado tem de ser desta empresa e não o próprio; os membros a
 * avisar têm de ser da empresa.
 */
export async function assertActionsAllowed(
  userId: string,
  companyId: string,
  graph: WorkflowGraph,
  strict: boolean,
  deps: WorkflowDeps,
  previous?: WorkflowGraph,
  workflowId?: string,
): Promise<void> {
  const before = new Map(previous?.nodes.map((node) => [node.id, node]));
  if (strict) {
    const problems = nodeProblems(graph);
    if (problems.length) {
      const node = graph.nodes.find((item) => item.id === problems[0].nodeId);
      throw new BadRequestException(
        `O passo "${node?.name ?? problems[0].nodeId}" tem campos por preencher ou inválidos`,
      );
    }
  }

  const checkedProjects = new Set<string>();
  let grants: Awaited<ReturnType<typeof companyPermissionsOf>> | null = null;
  let memberIds: Set<string> | null = null;
  for (const node of graph.nodes) {
    const definition = nodeDefinition(node.type);
    if (!definition) continue;
    if (previous && !nodeChanged(before.get(node.id), node)) continue;
    const kinds = new Set(fieldsOf(definition).map((field) => field.kind));

    const needed = (definition.permissions ?? []).filter(isCompanyPermission);
    if (needed.length) {
      if (!grants) {
        const company = await deps.companyRepository.findById(companyId);
        if (!company) throw new BadRequestException('A empresa já não existe');
        grants = await companyPermissionsOf(
          userId,
          company,
          deps.companyRepository,
        );
      }
      const own = grants;
      if (!needed.some((permission) => own.has(permission)))
        throw new BadRequestException(
          `Passo "${node.name}": precisas da permissão ${needed.join(' ou ')} na empresa`,
        );
    }

    const repoId = kinds.has('githubRepo') ? text(node.config.repositoryId) : null;
    if (repoId) {
      const repository = await deps.workflowRepository.findRepository(repoId);
      if (!repository || repository.companyId !== companyId)
        throw new BadRequestException(
          `Passo "${node.name}": o repositório não é desta empresa`,
        );
      if (strict && definition.sideEffects && !repository.connection.canWriteIssues)
        throw new BadRequestException(
          `Passo "${node.name}": a chave do GitHub deste repositório não pode escrever nas issues`,
        );
    }

    const calledId = kinds.has('workflow') ? text(node.config.workflowId) : null;
    if (calledId) {
      if (calledId === workflowId && node.type !== 'trigger.error')
        throw new BadRequestException(
          `Passo "${node.name}": um workflow não se chama a si próprio`,
        );
      const called = await deps.workflowRepository.findWorkflow(calledId);
      if (!called || called.companyId !== companyId)
        throw new BadRequestException(
          `Passo "${node.name}": o workflow escolhido não é desta empresa`,
        );
    }

    if (kinds.has('users') && Array.isArray(node.config.users)) {
      if (!memberIds)
        memberIds = new Set(
          (await deps.workflowRepository.findMemberOptions(companyId)).map(
            (member) => member.id,
          ),
        );
      const known = memberIds;
      if (node.config.users.some((id) => typeof id !== 'string' || !known.has(id)))
        throw new BadRequestException(
          `Passo "${node.name}": há pessoas a avisar que já não são da empresa`,
        );
    }

    const projectId = kinds.has('project') ? text(node.config.projectId) : null;
    if (projectId && !checkedProjects.has(projectId)) {
      try {
        await assertProjectAccess(
          userId,
          companyId,
          projectId,
          'edit',
          deps.companyRepository,
          deps.projectRepository,
        );
      } catch (error) {
        throw new BadRequestException(
          `Passo "${node.name}": ${(error as Error).message}`,
        );
      }
      checkedProjects.add(projectId);
    }
    const stateId = kinds.has('state') ? text(node.config.stateId) : null;
    if (stateId) {
      const stateProject =
        await deps.workflowRepository.findStateProject(stateId);
      if (!projectId || stateProject !== projectId)
        throw new BadRequestException(
          `Passo "${node.name}": a coluna não é do projeto escolhido`,
        );
    }

    const repositoryId = kinds.has('repository')
      ? text(node.config.repositoryId)
      : null;
    if (repositoryId) {
      const repository =
        await deps.workflowRepository.findRepository(repositoryId);
      if (!repository || repository.companyId !== companyId)
        throw new BadRequestException(
          `Passo "${node.name}": o repositório não é desta empresa`,
        );
      if (strict && (!repository.watched || repository.connection.paused))
        throw new BadRequestException(
          `Passo "${node.name}": o repositório não está a ser vigiado — liga-o em Definições → Apps ligadas`,
        );
    }
  }
}
