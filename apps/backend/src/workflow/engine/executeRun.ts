import { Logger } from '@nestjs/common';
import { nodeDefinition } from '../nodes/nodeRegistry';
import { NodeDeps, NodeResult } from '../nodes/nodeTypes';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { buildForEachRuns } from '../helpers/buildForEachRuns';
import { buildSubworkflowRun } from '../helpers/buildSubworkflowRun';
import { capJson } from '../helpers/capJson';
import {
  ChildRun,
  childrenOfNode,
  forEachResult,
} from '../helpers/childResults';
import { readSettings } from '../helpers/readSettings';
import { renderTemplate } from '../helpers/renderTemplate';
import { retryPlan } from '../helpers/retryPlan';
import { runData } from '../helpers/runData';
import { stepInput } from '../helpers/stepInput';
import {
  advancePending,
  isPortConnected,
  nextRunnable,
} from '../helpers/walkGraph';
import { graphOf } from '../helpers/workflowView';
import {
  ERROR_PORT,
  MAX_QUEUED_PER_WORKFLOW,
  MAX_STEPS_PER_RUN,
  WorkflowGraph,
  WorkflowNode,
} from '../workflow.types';
import { modulesOfNode, RunGate } from './runGate';

/** O tempo máximo de um passo (um nó pode pedir mais, `timeoutMs`, e o passo encurtá-lo). */
const STEP_TIMEOUT_MS = 60_000;
const MAX_STEP_TIMEOUT_MS = 300_000;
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

/** O tempo máximo de um passo: o do tipo, ou o `timeoutSeconds` do passo (até 5 min). */
function timeoutOf(node: WorkflowNode): number {
  const base = nodeDefinition(node.type)?.timeoutMs ?? STEP_TIMEOUT_MS;
  const seconds = Number(node.config.timeoutSeconds);
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(MAX_STEP_TIMEOUT_MS, seconds * 1000)
    : base;
}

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

const listOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];

/** Como uma execução acabou, para o que vem a seguir (os gatilhos de erro, recomeçar). */
export interface FinishedRun {
  runId: string;
  workflowId: string;
  companyId: string;
  status: 'succeeded' | 'failed';
  error: string | null;
  /** O passo que a fez falhar (o primeiro). */
  failedNode: { id: string; name: string } | null;
  /** Um «Finalizar» pediu para correr o workflow outra vez. */
  restart: boolean;
}

export interface ExecuteRunOptions {
  logger?: Logger;
  /** A empresa, os módulos e o autor de cada passo vistos outra vez antes de cada passo. */
  gate?: RunGate;
  /** Depois de acabar (bem ou mal): os gatilhos de erro e o recomeço (`restart`). */
  afterFinish?: (finished: FinishedRun) => Promise<void>;
  now?: () => Date;
}

/** Um passo à espera (`waiting`): de uma hora, ou de execuções de dentro. */
interface WaitingStep {
  stepId: string;
  until: Date | null;
  kind: string | null;
  port: string | null;
  output: unknown;
}

/**
 * Corre uma execução até ao fim, ou até só haver passos à espera, um passo de cada vez
 * (`nextRunnable`). A fila dos nós por correr (`pending`) grava-se depois de cada passo:
 * depois de um reinício continua de onde ia (o passo que ficou a meio fica `interrupted`
 * e corre outra vez — as ações são idempotentes, pela execução de origem e pelo nó).
 *
 * Um passo que falha volta a tentar-se se tiver `retries` (a execução fica `waiting` até à
 * tentativa seguinte); depois segue pela porta `error` se estiver ligada, ou pela primeira
 * com `onFail` `continue`; senão, com `onError` `stop` a execução falha logo e com
 * `continue` os outros ramos seguem e ela acaba falhada. Um «Esperar», um «Para cada» e um
 * subworkflow põem o passo `waiting`: a execução corre os outros ramos e, sem mais nada,
 * fica `waiting` (o runner acorda-a na hora, ou quando as de dentro acabam). Um
 * «Finalizar» acaba-a logo. Antes de cada passo vê se alguém a cancelou, se a empresa está
 * ativa com os módulos ligados (senão cancela-a) e se quem guardou o passo ainda o pode
 * fazer (senão o passo falha).
 */
export async function executeRun(
  runId: string,
  repository: PrismaWorkflowRepository,
  nodeDeps: NodeDeps,
  { logger, gate, afterFinish, now = () => new Date() }: ExecuteRunOptions = {},
): Promise<void> {
  const run = await repository.findRun(runId);
  if (!run || run.status !== 'running') return;
  const workflow = await repository.findWorkflow(run.workflowId);
  const settings = readSettings(workflow?.settings);
  const graph = run.graph as unknown as WorkflowGraph;
  const triggerData = (run.triggerData ?? {}) as Record<string, unknown>;
  const callChain = listOf(triggerData.callChain);
  const parentRunId =
    (run as { parentRunId?: string | null }).parentRunId ?? null;

  const data = runData({
    ...run,
    seed: (run as { seed?: unknown }).seed,
  });
  const done = new Set<string>();
  const waiting = new Map<string, WaitingStep>();
  // A próxima tentativa de cada passo que falhou com `retries` (e a hora dela)
  const retries = new Map<string, { attempt: number; at: Date }>();
  let lastOutput: unknown = null;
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
    const stepWait = (step as { waitUntil?: Date | null }).waitUntil ?? null;
    const attempt = (step as { attempt?: number }).attempt ?? 1;
    if (step.status === 'waiting') {
      const output = (step.output ?? {}) as Record<string, unknown>;
      waiting.set(step.nodeId, {
        stepId: step.id,
        until: stepWait,
        kind: typeof output.kind === 'string' ? output.kind : null,
        port: step.port,
        output: step.output,
      });
      continue;
    }
    if (step.status === 'failed' && stepWait) {
      retries.set(step.nodeId, { attempt: attempt + 1, at: stepWait });
      continue;
    }
    retries.delete(step.nodeId);
    done.add(step.nodeId);
    if (step.status === 'succeeded' || step.port === ERROR_PORT)
      data[step.nodeId] = step.output;
    if (step.status === 'succeeded') lastOutput = step.output;
  }

  const originRunId = await originRunOf(run, repository);
  let pending = [...run.pending];
  let failure = run.error;
  let failedNode: FinishedRun['failedNode'] = null;
  let count = run.steps.length;

  const finish = async (
    error: string | null,
    options: { result?: unknown; restart?: boolean } = {},
  ) => {
    const finished = await repository.updateRunIf(runId, ['running'], {
      status: error ? 'failed' : 'succeeded',
      error,
      pending: [],
      waitUntil: null,
      result: capJson(options.result ?? lastOutput),
      finishedAt: new Date(),
    });
    if (finished && afterFinish)
      await afterFinish({
        runId,
        workflowId: run.workflowId,
        companyId: run.companyId,
        status: error ? 'failed' : 'succeeded',
        error,
        failedNode,
        restart: Boolean(options.restart),
      }).catch((hookError: Error) =>
        logger?.warn(`Execução ${runId}, depois de acabar: ${hookError.message}`),
      );
  };
  const cancel = async (error: string) => {
    logger?.warn(`Workflow ${run.workflowId}, execução ${runId}: ${error}`);
    await repository.updateRunIf(runId, ['running'], {
      status: 'cancelled',
      error,
      pending: [],
      waitUntil: null,
      finishedAt: new Date(),
    });
  };
  const save = () =>
    repository.updateRunIf(runId, ['running'], { pending, error: failure });

  /**
   * Um passo que falhou (já gravado): segue pela porta de erro, ou pela primeira com
   * `onFail` `continue`; senão conta para a execução. Devolve a porta, ou `stop` se a
   * execução acabou aqui.
   */
  const failed = async (
    node: WorkflowNode,
    stepId: string,
    message: string,
  ): Promise<string | null | 'stop'> => {
    const definition = nodeDefinition(node.type);
    const handled = isPortConnected(graph, node.id, ERROR_PORT);
    const continues = !handled && node.config.onFail === 'continue';
    const port = handled
      ? ERROR_PORT
      : continues
        ? (definition?.ports[0] ?? null)
        : null;
    if (port) data[node.id] = { error: message };
    await repository.updateStep(stepId, {
      status: 'failed',
      port,
      error: message,
      output: port ? { error: message } : undefined,
      waitUntil: null,
      finishedAt: new Date(),
    });
    if (port) return port;
    logger?.warn(`Workflow ${run.workflowId}, passo "${node.name}": ${message}`);
    failedNode = failedNode ?? { id: node.id, name: node.name };
    if (settings.onError === 'stop') {
      await finish(`${node.name}: ${message}`);
      return 'stop';
    }
    failure = failure ?? `${node.name}: ${message}`;
    return null;
  };

  // Os passos à espera que já podem seguir: a hora chegou, as de dentro acabaram
  let children: ChildRun[] | null = null;
  for (const [nodeId, wait] of [...waiting]) {
    const node = graph.nodes.find((item) => item.id === nodeId);
    if (!node) {
      waiting.delete(nodeId);
      pending = pending.filter((id) => id !== nodeId);
      continue;
    }
    let port: string | null = null;
    if (wait.until) {
      if (wait.until.getTime() > now().getTime()) continue;
      port = wait.port ?? 'out';
      const output = (wait.output ?? {}) as Record<string, unknown>;
      await repository.updateStep(wait.stepId, {
        status: 'succeeded',
        port,
        waitUntil: null,
        finishedAt: new Date(),
      });
      data[nodeId] = output;
      lastOutput = output;
    } else {
      children = children ?? (await repository.findChildRuns(runId));
      const mine = childrenOfNode(children, nodeId);
      if (mine.some((child) => ['queued', 'running', 'waiting'].includes(child.status)))
        continue;
      if (wait.kind === 'subworkflow') {
        const child = mine[0];
        if (!child || child.status !== 'succeeded') {
          waiting.delete(nodeId);
          const message = child
            ? `O workflow chamado ${child.status === 'cancelled' ? 'foi cancelado' : 'falhou'}${child.error ? `: ${child.error}` : ''}`
            : 'A execução do workflow chamado desapareceu';
          const outcome = await failed(node, wait.stepId, message.slice(0, 4000));
          if (outcome === 'stop') return;
          done.add(nodeId);
          pending = advancePending(graph, pending, done, nodeId, outcome);
          continue;
        }
        const output = {
          ...((wait.output ?? {}) as Record<string, unknown>),
          runId: child.id,
          result: child.result ?? null,
        };
        port = 'out';
        await repository.updateStep(wait.stepId, {
          status: 'succeeded',
          port,
          output: capJson(output),
          finishedAt: new Date(),
        });
        data[nodeId] = output;
        lastOutput = output;
      } else {
        const output = forEachResult(mine);
        port = 'out';
        await repository.updateStep(wait.stepId, {
          status: 'succeeded',
          port,
          output: capJson(output),
          finishedAt: new Date(),
        });
        data[nodeId] = output;
        lastOutput = output;
      }
    }
    waiting.delete(nodeId);
    done.add(nodeId);
    pending = advancePending(graph, pending, done, nodeId, port);
  }

  // Os que não podem correr agora: à espera, ou com a próxima tentativa mais à frente
  const blockedNow = () => {
    const blocked = new Set(waiting.keys());
    for (const [nodeId, retry] of retries)
      if (retry.at.getTime() > now().getTime()) blocked.add(nodeId);
    return blocked;
  };

  for (;;) {
    const blocked = blockedNow();
    const nodeId = nextRunnable(graph, pending, done, blocked);
    if (nodeId === null) break;
    if (++count > MAX_STEPS_PER_RUN)
      return finish('A execução passou do número máximo de passos');
    if ((await repository.findRunStatus(runId)) !== 'running') return;

    const node = graph.nodes.find((item) => item.id === nodeId);
    if (!node) {
      pending = pending.filter((id) => id !== nodeId);
      continue;
    }
    const definition = nodeDefinition(node.type);
    const blockedBy = gate
      ? await gate.companyBlock(run.companyId, modulesOfNode(node))
      : null;
    if (blockedBy) return cancel(blockedBy);
    const attempt = retries.get(node.id)?.attempt ?? 1;
    retries.delete(node.id);
    const step = await repository.createStep({
      runId,
      nodeId: node.id,
      nodeName: node.name,
      nodeType: node.type,
      status: 'running',
      attempt,
      input: capJson(stepInput(node, data)),
    });

    let port: string | null;
    try {
      if (!definition)
        throw new Error(`O tipo de passo "${node.type}" já não existe`);
      const denied = gate ? await gate.authorBlock(run, node) : null;
      if (denied) throw new Error(denied);
      const actorId =
        (gate?.authorOf ? await gate.authorOf(run, node) : null) ??
        run.triggeredById ??
        '';
      const key = `${originRunId}:${node.id}`;
      const previous = inFlight.get(key);
      const timeout = timeoutOf(node);
      if (previous && !(await settledWithin(previous, timeout)))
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
        actorId,
        simulate: false,
        callChain,
        graph,
      });
      inFlight.set(key, work);
      void work
        .catch(() => undefined)
        .finally(() => {
          if (inFlight.get(key) === work) inFlight.delete(key);
        });
      const result = await withTimeout(work, timeout, controller);
      port = result.port ?? definition.ports[0] ?? null;

      if (result.stop) {
        await repository.updateStep(step.id, {
          status: 'succeeded',
          port: null,
          output: capJson(result.output),
          finishedAt: new Date(),
        });
        const { status, message } = result.stop;
        if (status === 'failed') {
          failedNode = { id: node.id, name: node.name };
          return finish(`${node.name}: ${message || 'Acabou com falha'}`, {
            result: result.output,
          });
        }
        return finish(null, {
          result: result.output,
          restart: status === 'restart' && !parentRunId,
        });
      }

      if (result.waitUntil) {
        await repository.updateStep(step.id, {
          status: 'waiting',
          port,
          output: capJson(result.output),
          waitUntil: result.waitUntil,
        });
        waiting.set(node.id, {
          stepId: step.id,
          until: result.waitUntil,
          kind: 'wait',
          port,
          output: result.output,
        });
        data[node.id] = result.output;
        if (!(await save())) return;
        continue;
      }

      if (result.children) {
        const runs = buildForEachRuns(
          run,
          graph,
          node.id,
          result.children.items,
          data,
          originRunId,
        );
        await repository.updateStep(step.id, {
          status: 'waiting',
          port: 'out',
          output: capJson({ ...result.output, kind: 'for_each' }),
        });
        await repository.createRuns(runs);
        waiting.set(node.id, {
          stepId: step.id,
          until: null,
          kind: 'for_each',
          port: 'out',
          output: result.output,
        });
        if (!(await save())) return;
        continue;
      }

      if (result.subworkflow) {
        const { workflowId, wait } = result.subworkflow;
        const target = await repository.findWorkflow(workflowId);
        if (!target || target.companyId !== run.companyId)
          throw new Error('O workflow a chamar já não existe nesta empresa');
        if ((await repository.countQueued(workflowId)) >= MAX_QUEUED_PER_WORKFLOW)
          throw new Error(
            `O workflow "${target.name}" já tem ${MAX_QUEUED_PER_WORKFLOW} execuções em fila`,
          );
        controller.signal.throwIfAborted();
        const child = await repository.createRun(
          buildSubworkflowRun(
            target,
            graphOf(target),
            {
              runId,
              nodeId: node.id,
              workflowId: run.workflowId,
              triggeredById: run.triggeredById,
            },
            result.subworkflow.data,
            callChain,
            wait,
          ),
        );
        const output = { ...result.output, runId: child.id };
        if (wait) {
          await repository.updateStep(step.id, {
            status: 'waiting',
            port: 'out',
            output: capJson({ ...output, kind: 'subworkflow' }),
          });
          waiting.set(node.id, {
            stepId: step.id,
            until: null,
            kind: 'subworkflow',
            port: 'out',
            output,
          });
          if (!(await save())) return;
          continue;
        }
        result.output = output;
      }

      data[node.id] = result.output;
      lastOutput = result.output;
      await repository.updateStep(step.id, {
        status: 'succeeded',
        port,
        output: capJson(result.output),
        finishedAt: new Date(),
      });
    } catch (error) {
      const message = errorText(error);
      const retryAt = retryPlan(node.config, attempt, now());
      if (retryAt) {
        await repository.updateStep(step.id, {
          status: 'failed',
          error: message,
          waitUntil: retryAt,
          finishedAt: new Date(),
        });
        retries.set(node.id, { attempt: attempt + 1, at: retryAt });
        if (!(await save())) return;
        continue;
      }
      const outcome = await failed(node, step.id, message);
      if (outcome === 'stop') return;
      port = outcome;
    }

    done.add(node.id);
    pending = advancePending(graph, pending, done, node.id, port);
    if (!(await save())) return;
  }

  // Sem nada para correr agora: à espera (de uma hora ou das de dentro), ou acabou
  const blocked = blockedNow();
  if (pending.some((id) => blocked.has(id))) {
    const times = [
      ...[...waiting.values()].map((wait) => wait.until),
      ...[...retries.values()].map((retry) => retry.at),
    ].filter((at): at is Date => at !== null);
    const until = times.length
      ? new Date(Math.min(...times.map((at) => at.getTime())))
      : null;
    await repository.updateRunIf(runId, ['running'], {
      status: 'waiting',
      pending,
      error: failure,
      waitUntil: until,
    });
    return;
  }
  await finish(failure);
}

