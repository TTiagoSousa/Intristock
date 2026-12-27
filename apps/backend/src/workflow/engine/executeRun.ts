import { Logger } from '@nestjs/common';
import { nodeDefinition } from '../nodes/nodeRegistry';
import { NodeDeps, NodeResult } from '../nodes/nodeTypes';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { capJson } from '../helpers/capJson';
import { readSettings } from '../helpers/readSettings';
import { renderTemplate } from '../helpers/renderTemplate';
import { stepInput } from '../helpers/stepInput';
import {
  advancePending,
  isPortConnected,
  nextRunnable,
} from '../helpers/walkGraph';
import {
  ERROR_PORT,
  MAX_STEPS_PER_RUN,
  WorkflowGraph,
} from '../workflow.types';
import { modulesOfNode, RunGate } from './runGate';

/** O tempo máximo de um passo. */
const STEP_TIMEOUT_MS = 60_000;
export const INTERRUPTED =
  'Interrompido (o servidor reiniciou a meio deste passo)';
const STILL_RUNNING =
  'A tentativa anterior deste passo ainda está a correr — não se corre outra vez por cima dela';
/** Quantas repetições se seguem até à execução de origem. */
const MAX_RETRY_HOPS = 50;

const errorText = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 4000);

/** Um passo parado por um reinício: nunca conta como feito (corre outra vez). */
export const isInterrupted = (step: { status: string; error: string | null }) =>
  step.status === 'interrupted' ||
  // As de antes de haver o estado `interrupted`
  (step.status === 'failed' && step.error === INTERRUPTED);

/**
 * As tentativas de cada passo que ainda podem estar a correr neste processo (pela
 * execução de origem e pelo nó): um passo que passou do tempo continua em fundo até o
 * `AbortSignal` o parar, e não se corre outra vez por cima dele.
 */
const inFlight = new Map<string, Promise<unknown>>();

const settledWithin = (promise: Promise<unknown>, ms: number) =>
  new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    promise.then(
      () => (clearTimeout(timer), resolve(true)),
      () => (clearTimeout(timer), resolve(true)),
    );
  });

const withTimeout = <T>(
  promise: Promise<T>,
  ms: number,
  controller: AbortController,
) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const error = new Error(`O passo passou de ${ms / 1000} s`);
      controller.abort(error);
      reject(error);
    }, ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });

/** A primeira execução de uma repetição (a de origem guarda-se também nos dados). */
async function originRunOf(
  run: { id: string; retryOfId: string | null; triggerData: unknown },
  repository: PrismaWorkflowRepository,
): Promise<string> {
  const stored = (run.triggerData as Record<string, unknown> | null)
    ?.originRunId;
  if (typeof stored === 'string' && stored) return stored;
  let origin = run.id;
  let next = run.retryOfId;
  for (let hop = 0; next && hop < MAX_RETRY_HOPS; hop++) {
    origin = next;
    const before = await repository.findRetryOf(next);
    if (before === undefined) break;
    next = before;
  }
  return origin;
}

export interface ExecuteRunOptions {
  logger?: Logger;
  /** A empresa, os módulos e o autor de cada passo vistos outra vez antes de cada passo. */
  gate?: RunGate;
}

/**
 * Corre uma execução até ao fim, um passo de cada vez (`nextRunnable`). A fila dos nós
 * por correr (`pending`) grava-se depois de cada passo: depois de um reinício continua
 * de onde ia (o passo que ficou a meio fica `interrupted` e corre outra vez — as ações
 * são idempotentes, pela execução de origem e pelo nó). Um passo que falha segue pela
 * porta `error` se estiver ligada; senão, com `onError` `stop` a execução falha logo e
 * com `continue` os outros ramos seguem e ela acaba falhada. Antes de cada passo vê se
 * alguém a cancelou, se a empresa está ativa com os módulos ligados (senão cancela-a) e
 * se quem guardou o passo ainda o pode fazer (senão o passo falha).
 */
export async function executeRun(
  runId: string,
  repository: PrismaWorkflowRepository,
  nodeDeps: NodeDeps,
  { logger, gate }: ExecuteRunOptions = {},
): Promise<void> {
  const run = await repository.findRun(runId);
  if (!run || run.status !== 'running') return;
  const workflow = await repository.findWorkflow(run.workflowId);
  const settings = readSettings(workflow?.settings);
  const graph = run.graph as unknown as WorkflowGraph;

  const data: Record<string, unknown> = {
    ...((run.triggerData ?? {}) as Record<string, unknown>),
    run: { id: run.id, trigger: run.trigger },
  };
  const done = new Set<string>();
  for (const step of run.steps) {
    if (step.status === 'running') {
      await repository.updateStep(step.id, {
        status: 'interrupted',
        error: INTERRUPTED,
        finishedAt: new Date(),
      });
      continue;
    }
    if (isInterrupted(step)) continue;
    done.add(step.nodeId);
    if (step.status === 'succeeded' || step.port === ERROR_PORT)
      data[step.nodeId] = step.output;
  }

  const originRunId = await originRunOf(run, repository);
  let pending = [...run.pending];
  let failure = run.error;
  let count = run.steps.length;

  const finish = async (error: string | null) => {
    await repository.updateRunIf(runId, ['running'], {
      status: error ? 'failed' : 'succeeded',
      error,
      pending: [],
      finishedAt: new Date(),
    });
  };
  const cancel = async (error: string) => {
    logger?.warn(`Workflow ${run.workflowId}, execução ${runId}: ${error}`);
    await repository.updateRunIf(runId, ['running'], {
      status: 'cancelled',
      error,
      pending: [],
      finishedAt: new Date(),
    });
  };

  while (pending.length) {
    if (++count > MAX_STEPS_PER_RUN)
      return finish('A execução passou do número máximo de passos');
    if ((await repository.findRunStatus(runId)) !== 'running') return;

    const nodeId = nextRunnable(graph, pending, done);
    const node = graph.nodes.find((item) => item.id === nodeId);
    if (!node) {
      pending = pending.filter((id) => id !== nodeId);
      continue;
    }
    const definition = nodeDefinition(node.type);
    const blocked = gate
      ? await gate.companyBlock(run.companyId, modulesOfNode(node))
      : null;
    if (blocked) return cancel(blocked);
    const step = await repository.createStep({
      runId,
      nodeId: node.id,
      nodeName: node.name,
      nodeType: node.type,
      status: 'running',
      input: capJson(stepInput(node, data)),
    });

    let port: string | null;
    try {
      if (!definition)
        throw new Error(`O tipo de passo "${node.type}" já não existe`);
      const denied = gate ? await gate.authorBlock(run, node) : null;
      if (denied) throw new Error(denied);
      const key = `${originRunId}:${node.id}`;
      const previous = inFlight.get(key);
      if (previous && !(await settledWithin(previous, STEP_TIMEOUT_MS)))
        throw new Error(STILL_RUNNING);
      const controller = new AbortController();
      const work: Promise<NodeResult> = definition.run({
        node,
        config: node.config,
        data,
        render: (template) => renderTemplate(template, data),
        companyId: run.companyId,
        workflowId: run.workflowId,
        runId,
        originRunId,
        signal: controller.signal,
        deps: nodeDeps,
      });
      inFlight.set(key, work);
      void work
        .catch(() => undefined)
        .finally(() => {
          if (inFlight.get(key) === work) inFlight.delete(key);
        });
      const result = await withTimeout(work, STEP_TIMEOUT_MS, controller);
      port = result.port ?? definition.ports[0] ?? null;
      data[node.id] = result.output;
      await repository.updateStep(step.id, {
        status: 'succeeded',
        port,
        output: capJson(result.output),
        finishedAt: new Date(),
      });
    } catch (error) {
      const message = errorText(error);
      const handled = isPortConnected(graph, node.id, ERROR_PORT);
      port = handled ? ERROR_PORT : null;
      if (handled) data[node.id] = { error: message };
      await repository.updateStep(step.id, {
        status: 'failed',
        port,
        error: message,
        output: handled ? { error: message } : undefined,
        finishedAt: new Date(),
      });
      if (!handled) {
        logger?.warn(
          `Workflow ${run.workflowId}, passo "${node.name}": ${message}`,
        );
        if (settings.onError === 'stop')
          return finish(`${node.name}: ${message}`);
        failure = failure ?? `${node.name}: ${message}`;
      }
    }

    done.add(node.id);
    pending = advancePending(graph, pending, done, node.id, port);
    const still = await repository.updateRunIf(runId, ['running'], {
      pending,
      error: failure,
    });
    if (!still) return;
  }
  await finish(failure);
}
