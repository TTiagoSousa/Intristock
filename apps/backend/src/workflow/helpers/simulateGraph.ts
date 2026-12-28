import { nodeDefinition } from '../nodes/nodeRegistry';
import { NodeDeps } from '../nodes/nodeTypes';
import {
  ERROR_PORT,
  MAX_SIMULATED_STEPS,
  WorkflowGraph,
} from '../workflow.types';
import { dryRunResult } from './dryRunResult';
import { renderTemplate } from './renderTemplate';
import { runData } from './runData';
import { advancePending, isPortConnected, nextRunnable } from './walkGraph';
import { triggerOf } from './parseGraph';

export interface SimulatedStep {
  nodeId: string;
  status: 'succeeded' | 'failed';
  port: string | null;
  output: unknown;
  error: string | null;
  simulated: true;
}

const STEP_TIMEOUT_MS = 30_000;

/**
 * Corre o desenho em memória, sem gravar nada: os passos que leem correm a sério (com a
 * conta de quem simula, `actorId`, e as permissões dele), os que escrevem (`sideEffects`)
 * só dizem o que fariam (`dryRunResult`). Um «Esperar» não espera, um «Para cada» segue
 * pelo `item` com o primeiro item e depois por `out`, um subworkflow não corre e um
 * «Finalizar» acaba. Com `stopAt`, para depois desse passo. No máximo 200 passos.
 */
export async function simulateGraph(
  graph: WorkflowGraph,
  input: {
    companyId: string;
    workflowId: string;
    actorId: string;
    data?: Record<string, unknown>;
    stopAt?: string;
  },
  nodeDeps: NodeDeps,
): Promise<SimulatedStep[]> {
  const trigger = triggerOf(graph);
  if (!trigger) return [];
  const runId = `simulation:${input.workflowId}`;
  const data = runData({
    id: runId,
    trigger: 'manual',
    triggerData: {
      trigger: 'manual',
      data: input.data ?? {},
      ...(input.data ?? {}),
    },
  });
  const steps: SimulatedStep[] = [];
  const done = new Set<string>();
  let pending = [trigger.id];

  while (steps.length < MAX_SIMULATED_STEPS) {
    const nodeId = nextRunnable(graph, pending, done);
    if (nodeId === null) break;
    const node = graph.nodes.find((item) => item.id === nodeId);
    if (!node) {
      pending = pending.filter((id) => id !== nodeId);
      continue;
    }
    const definition = nodeDefinition(node.type);
    const render = (template: unknown) => renderTemplate(template, data);
    let port: string | null = null;
    let ended = false;
    let extra: string[] = [];
    try {
      if (!definition)
        throw new Error(`O tipo de passo "${node.type}" já não existe`);
      if (definition.sideEffects) {
        const result = dryRunResult(node, definition, render);
        port = result.port;
        data[node.id] = result.output;
        steps.push({
          nodeId,
          status: 'succeeded',
          port,
          output: result.output,
          error: null,
          simulated: true,
        });
      } else {
        const controller = new AbortController();
        const timer = setTimeout(
          () => controller.abort(new Error('O passo passou do tempo')),
          STEP_TIMEOUT_MS,
        );
        const result = await definition
          .run({
            node,
            config: node.config,
            data,
            render,
            companyId: input.companyId,
            workflowId: input.workflowId,
            runId,
            originRunId: runId,
            signal: controller.signal,
            deps: nodeDeps,
            actorId: input.actorId,
            simulate: true,
            callChain: [],
            graph,
          })
          .finally(() => clearTimeout(timer));
        port = result.port ?? definition.ports[0] ?? null;
        let output: Record<string, unknown> = result.output;
        if (result.children) {
          // O primeiro item pelo ramo `item`; depois segue por `out`
          const first = result.children.items[0];
          output = {
            ...output,
            item: first,
            index: 0,
            simulatedItems: result.children.items.length,
          };
          extra = advancePending(graph, [], new Set(done), node.id, 'item');
          port = 'out';
        }
        if (result.subworkflow)
          output = {
            ...output,
            simulated: true,
            wouldCall: result.subworkflow.workflowId,
          };
        if (result.stop) {
          port = null;
          ended = true;
        }
        data[node.id] = output;
        steps.push({
          nodeId,
          status: 'succeeded',
          port,
          output,
          error: null,
          simulated: true,
        });
      }
    } catch (error) {
      const message = (
        error instanceof Error ? error.message : String(error)
      ).slice(0, 2000);
      port = isPortConnected(graph, node.id, ERROR_PORT)
        ? ERROR_PORT
        : node.config.onFail === 'continue'
          ? (definition?.ports[0] ?? null)
          : null;
      if (port) data[node.id] = { error: message };
      steps.push({
        nodeId,
        status: 'failed',
        port,
        output: port ? { error: message } : null,
        error: message,
        simulated: true,
      });
    }
    done.add(node.id);
    if (ended || node.id === input.stopAt) break;
    pending = advancePending(
      graph,
      [...extra, ...pending],
      done,
      node.id,
      port,
    );
  }
  return steps;
}
