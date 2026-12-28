import { BadRequestException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client/client';
import { UpdateWorkflowDto } from '../dto/workflow.dto';
import { WorkflowGraph } from '../workflow.types';
import { assertActionsAllowed } from './assertActionsAllowed';
import { assertCompanyLinks } from './assertCompanyLinks';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { initialTriggerState } from './initialTriggerState';
import { nextNodeAuthors, readNodeAuthors } from './nodeAuthors';
import { parseGraph } from './parseGraph';
import { readSettings } from './readSettings';
import { triggerKey } from './triggerKey';
import { graphOf } from './workflowView';
import { WorkflowDeps } from './workflowDeps';
import { findWorkflowDetail } from './findWorkflowDetail';

/**
 * Guarda o workflow (editor): o nome, as ligações ao software e ao projeto, o desenho,
 * o máximo em paralelo e as definições. Mudar o desenho ou as definições guarda uma
 * versão (ficam as 30 últimas). O desenho valida-se sempre (e o que os passos novos ou
 * mudados fazem tem de ser permitido a quem guarda; os outros ficam de quem os guardou,
 * `settings.nodeAuthors`, visto outra vez ao correr); ligado, tem de estar completo.
 * Mudar o gatilho de um ligado recomeça-o de agora (e a próxima volta de um horário
 * calcula-se outra vez).
 */
export async function updateWorkflow(
  userId: string,
  companyId: string,
  workflowId: string,
  dto: UpdateWorkflowDto,
  deps: WorkflowDeps,
) {
  const { workflow } = await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'edit',
    deps.companyRepository,
    deps.workflowRepository,
  );
  if ((dto.nodes === undefined) !== (dto.edges === undefined))
    throw new BadRequestException('Os passos e as ligações vão juntos');
  await assertCompanyLinks(companyId, dto, deps.workflowRepository);

  const current = graphOf(workflow);
  let graph: WorkflowGraph | null = null;
  if (dto.nodes !== undefined) {
    graph = parseGraph(dto.nodes, dto.edges);
    await assertActionsAllowed(
      userId,
      companyId,
      graph,
      workflow.enabled,
      deps,
      current,
      workflowId,
    );
  }

  const settings = dto.settings
    ? readSettings({ ...readSettings(workflow.settings), ...dto.settings })
    : null;
  const designChanged =
    (graph !== null && JSON.stringify(graph) !== JSON.stringify(current)) ||
    (settings !== null &&
      JSON.stringify(settings) !==
        JSON.stringify(readSettings(workflow.settings)));

  // Quem guardou cada passo (para ver ao correr se ainda o pode fazer)
  const authors = graph
    ? nextNodeAuthors(
        current,
        graph,
        readNodeAuthors(workflow.settings),
        userId,
        (await deps.workflowRepository.findLatestVersionAuthor(workflowId)) ??
          workflow.createdById,
      )
    : readNodeAuthors(workflow.settings);
  const storedSettings =
    settings || graph
      ? {
          ...(settings ?? readSettings(workflow.settings)),
          nodeAuthors: authors,
        }
      : null;

  const data: Prisma.CompanyWorkflowUncheckedUpdateInput = {
    ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
    ...(dto.description !== undefined
      ? { description: dto.description.trim() }
      : {}),
    ...(dto.softwareId !== undefined ? { softwareId: dto.softwareId } : {}),
    ...(dto.projectId !== undefined ? { projectId: dto.projectId } : {}),
    ...(dto.maxParallel !== undefined ? { maxParallel: dto.maxParallel } : {}),
    ...(graph
      ? {
          nodes: graph.nodes as unknown as Prisma.InputJsonArray,
          edges: graph.edges as unknown as Prisma.InputJsonArray,
        }
      : {}),
    ...(storedSettings ? { settings: storedSettings } : {}),
  };
  if (graph && workflow.enabled && triggerKey(graph) !== triggerKey(current)) {
    data.triggerState = initialTriggerState(graph);
    data.triggerVersion = { increment: 1 };
    // O agendador calcula a próxima volta do horário novo
    data.nextRunAt = null;
  }

  const saved = graph ?? current;
  await deps.workflowRepository.updateWorkflow(
    workflowId,
    data,
    designChanged
      ? {
          nodes: saved.nodes as unknown as Prisma.InputJsonArray,
          edges: saved.edges as unknown as Prisma.InputJsonArray,
          settings: { ...(settings ?? readSettings(workflow.settings)) },
          createdById: userId,
        }
      : undefined,
  );
  return findWorkflowDetail(userId, companyId, workflowId, deps);
}
