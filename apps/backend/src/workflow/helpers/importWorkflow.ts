import { BadRequestException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client/client';
import { ImportWorkflowDto } from '../dto/workflow.dto';
import { assertActionsAllowed } from './assertActionsAllowed';
import { assertWorkflowsArea } from './assertWorkflowsArea';
import { parseGraph, triggerOf } from './parseGraph';
import { readSettings } from './readSettings';
import { WorkflowDeps } from './workflowDeps';

/**
 * Um workflow a partir do JSON de outro (`workflows.create`): o desenho valida-se como ao
 * guardar (os passos têm de ser permitidos a quem importa: os projetos, os repositórios,
 * os workflows chamados e as pessoas têm de ser desta empresa), fica desligado e de quem
 * o importa (owner), com a primeira versão guardada.
 */
export async function importWorkflow(
  userId: string,
  companyId: string,
  dto: ImportWorkflowDto,
  deps: WorkflowDeps,
) {
  await assertWorkflowsArea(
    userId,
    companyId,
    deps.companyRepository,
    'workflows.create',
  );
  const graph = parseGraph(dto.graph.nodes, dto.graph.edges);
  if (!triggerOf(graph))
    throw new BadRequestException('O desenho importado não tem gatilho');
  await assertActionsAllowed(userId, companyId, graph, false, deps);
  const settings = readSettings(dto.settings ?? {});
  const authors = Object.fromEntries(
    graph.nodes.map((node) => [node.id, userId]),
  );
  const workflow = await deps.workflowRepository.createWorkflow({
    companyId,
    name: dto.name.trim(),
    description: dto.description?.trim() ?? '',
    softwareId: null,
    projectId: null,
    nodes: graph.nodes as unknown as Prisma.InputJsonArray,
    edges: graph.edges as unknown as Prisma.InputJsonArray,
    settings: { ...settings, nodeAuthors: authors },
    createdById: userId,
  });
  return { id: workflow.id };
}
