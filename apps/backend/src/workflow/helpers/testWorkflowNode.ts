import {
  BadRequestException,
  ForbiddenException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { TestWorkflowNodeDto } from '../dto/workflow.dto';
import { nodeDefinition } from '../nodes/nodeRegistry';
import { NodeDeps } from '../nodes/nodeTypes';
import { RUN_DATA_MAX } from '../workflow.types';
import { assertActionsAllowed } from './assertActionsAllowed';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { dryRunResult } from './dryRunResult';
import { parseGraph } from './parseGraph';
import { renderTemplate } from './renderTemplate';
import { runData } from './runData';
import { WorkflowDeps } from './workflowDeps';

const STEP_TIMEOUT_MS = 30_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * O «Testar passo» do editor, como no MyHomeLab (editor): corre só esse passo do desenho
 * por guardar, com o que os passos de trás deram (`inputs`, da simulação ou do teste de
 * cada um) e, para os que faltam, o que deram na última execução. Os passos que leem
 * correm a sério; os que escrevem, por omissão (`dryRun`), só mostram o que fariam (a
 * configuração com as fichas trocadas) — a sério só com `dryRun: false`, o papel de
 * runner e as ações permitidas a quem testa. Nada fica gravado nas execuções.
 */
export async function testWorkflowNode(
  userId: string,
  companyId: string,
  workflowId: string,
  dto: TestWorkflowNodeDto,
  deps: WorkflowDeps,
  nodeDeps: NodeDeps,
) {
  const access = await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'edit',
    deps.companyRepository,
    deps.workflowRepository,
  );
  if (
    JSON.stringify(dto.inputs ?? {}).length > RUN_DATA_MAX ||
    JSON.stringify(dto.data ?? {}).length > RUN_DATA_MAX
  )
    throw new PayloadTooLargeException(
      `Os dados do teste passam de ${RUN_DATA_MAX} caracteres`,
    );
  const graph = parseGraph(dto.graph.nodes, dto.graph.edges);
  const node = graph.nodes.find((item) => item.id === dto.nodeId);
  if (!node) throw new BadRequestException('O passo não está no desenho');
  const definition = nodeDefinition(node.type);
  if (!definition)
    throw new BadRequestException(
      `O tipo de passo "${node.type}" já não existe`,
    );
  const dryRun = dto.dryRun !== false;
  const real = Boolean(definition.sideEffects) && !dryRun;
  if (real) {
    if (!access.canRun)
      throw new ForbiddenException(
        'O teu papel neste workflow não deixa correr passos a sério',
      );
    await assertActionsAllowed(
      userId,
      companyId,
      { nodes: [node], edges: [] },
      false,
      deps,
    );
  }

  const runId = `test:${workflowId}:${node.id}:${Date.now()}`;
  const data = runData({
    id: runId,
    trigger: 'manual',
    triggerData: {
      trigger: 'manual',
      data: dto.data ?? {},
      ...(dto.data ?? {}),
    },
  });
  // O que falta: o que cada passo deu da última vez
  const samples =
    await deps.workflowRepository.findLatestStepOutputs(workflowId);
  for (const sample of samples)
    if (!(sample.nodeId in data) && sample.nodeId !== node.id)
      data[sample.nodeId] = sample.output;
  for (const [id, output] of Object.entries(dto.inputs ?? {}))
    if (id !== node.id) data[id] = output;

  const render = (template: unknown) => renderTemplate(template, data);
  const input = Object.fromEntries(
    Object.entries(node.config).map(([key, value]) => [
      key,
      typeof value === 'string' && value.includes('{{') ? render(value) : value,
    ]),
  );
  if (definition.sideEffects && dryRun) {
    const result = dryRunResult(node, definition, render);
    return {
      nodeId: node.id,
      status: 'succeeded' as const,
      port: result.port,
      input,
      output: result.output,
      error: null,
      simulated: true,
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new Error('O passo passou do tempo')),
    STEP_TIMEOUT_MS,
  );
  try {
    const result = await definition
      .run({
        node,
        config: node.config,
        data,
        render,
        companyId,
        workflowId,
        runId,
        originRunId: runId,
        signal: controller.signal,
        deps: nodeDeps,
        actorId: userId,
        simulate: !real,
        callChain: [],
        graph,
      })
      .finally(() => clearTimeout(timer));
    let output: Record<string, unknown> = isRecord(result.output)
      ? result.output
      : { value: result.output };
    if (result.children)
      output = {
        ...output,
        items: result.children.items.slice(0, 20),
        count: result.children.items.length,
      };
    if (result.subworkflow)
      output = {
        ...output,
        simulated: true,
        wouldCall: result.subworkflow.workflowId,
      };
    return {
      nodeId: node.id,
      status: 'succeeded' as const,
      port: result.stop ? null : (result.port ?? definition.ports[0] ?? null),
      input,
      output,
      error: null,
      simulated: !real && Boolean(definition.sideEffects),
    };
  } catch (error) {
    return {
      nodeId: node.id,
      status: 'failed' as const,
      port: null,
      input,
      output: null,
      error: (error instanceof Error ? error.message : String(error)).slice(
        0,
        2000,
      ),
      simulated: false,
    };
  }
}
