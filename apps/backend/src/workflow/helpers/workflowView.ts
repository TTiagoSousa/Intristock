import { CompanyWorkflow } from 'src/generated/prisma/client/client';
import { WorkflowGraph, WorkflowRole } from '../workflow.types';
import {
  WorkflowDetailRow,
  WorkflowListRow,
} from '../repositories/workflow-repository';
import { nodeProblems, triggerOf } from './parseGraph';
import { readSettings } from './readSettings';
import { workflowRoleAllows } from './workflowRoles';

export const graphOf = (workflow: CompanyWorkflow): WorkflowGraph => ({
  nodes: Array.isArray(workflow.nodes)
    ? (workflow.nodes as unknown as WorkflowGraph['nodes'])
    : [],
  edges: Array.isArray(workflow.edges)
    ? (workflow.edges as unknown as WorkflowGraph['edges'])
    : [],
});

/** Uma linha da lista: o gatilho, quantos passos, a última execução e o teu papel. */
export function workflowListView(row: WorkflowListRow, role: WorkflowRole) {
  const graph = graphOf(row);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    enabled: row.enabled,
    software: row.software,
    project: row.project,
    trigger: triggerOf(graph)?.type ?? null,
    steps: graph.nodes.length,
    lastRun: row.runs[0] ?? null,
    role,
    updatedAt: row.updatedAt,
  };
}

/** O aviso do gatilho (`queue_full`: a fila estava cheia e o gatilho espera), ou null. */
export function triggerWarningOf(
  raw: unknown,
): { kind: string; limit: number | null; at: string | null } | null {
  const warning =
    raw && typeof raw === 'object'
      ? (raw as Record<string, unknown>).warning
      : null;
  if (!warning || typeof warning !== 'object') return null;
  const { kind, limit, at } = warning as Record<string, unknown>;
  if (typeof kind !== 'string') return null;
  return {
    kind,
    limit: typeof limit === 'number' ? limit : null,
    at: typeof at === 'string' ? at : null,
  };
}

/** Um workflow com o desenho, as definições, os membros e o que podes fazer nele. */
export function workflowDetailView(
  row: WorkflowDetailRow,
  role: WorkflowRole,
  canRun: boolean,
  readOnly: boolean,
) {
  const graph = graphOf(row);
  return {
    id: row.id,
    companyId: row.companyId,
    name: row.name,
    description: row.description,
    enabled: row.enabled,
    software: row.software,
    project: row.project,
    nodes: graph.nodes,
    edges: graph.edges,
    maxParallel: row.maxParallel,
    settings: readSettings(row.settings),
    problems: nodeProblems(graph),
    triggerWarning: row.enabled ? triggerWarningOf(row.triggerState) : null,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    lastRun: row.runs[0] ?? null,
    members: row.members.map((member) => ({
      id: member.id,
      role: member.role,
      user: member.user,
      createdAt: member.createdAt,
    })),
    role,
    can: {
      edit: !readOnly && workflowRoleAllows(role, 'edit'),
      run: !readOnly && canRun,
      history: workflowRoleAllows(role, 'history'),
      manage: !readOnly && workflowRoleAllows(role, 'owner'),
    },
  };
}
