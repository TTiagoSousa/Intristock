import { WorkflowRole, WORKFLOW_ROLES } from '../workflow.types';

/**
 * O que uma rota pede dentro de um workflow: ler o desenho (`view`), ver as execuções
 * (`history`, runner), correr à mão (`run`, runner e o `workflows.run` da empresa),
 * mudar o desenho e as definições (`edit`) ou gerir os membros e apagar (`owner`).
 */
export type WorkflowNeed = 'view' | 'history' | 'run' | 'edit' | 'owner';

const RANK: Record<WorkflowRole, number> = {
  viewer: 0,
  runner: 1,
  editor: 2,
  owner: 3,
};
const NEEDED: Record<WorkflowNeed, number> = {
  view: 0,
  history: 1,
  run: 1,
  edit: 2,
  owner: 3,
};

export const isWorkflowRole = (value: unknown): value is WorkflowRole =>
  (WORKFLOW_ROLES as readonly unknown[]).includes(value);

/**
 * O papel de alguém num workflow: o dono da empresa e quem tem `workflows.manage`
 * contam como owner em todos; os outros têm o da lista ou nenhum (não o veem).
 */
export function resolveWorkflowRole(
  isCompanyOwner: boolean,
  canManage: boolean,
  memberRole: string | null | undefined,
): WorkflowRole | null {
  if (isCompanyOwner || canManage) return 'owner';
  return isWorkflowRole(memberRole) ? memberRole : null;
}

/** Se o papel chega (owner > editor > runner > viewer). */
export function workflowRoleAllows(
  role: WorkflowRole | null,
  need: WorkflowNeed,
): boolean {
  if (!role) return false;
  return RANK[role] >= NEEDED[need];
}

/**
 * Se uma mudança na lista dos membros deixa o workflow sem owner: o último owner não
 * sai nem deixa de o ser.
 */
export function leavesWithoutOwner(
  currentRole: string,
  nextRole: string | null,
  owners: number,
): boolean {
  if (currentRole !== 'owner' || nextRole === 'owner') return false;
  return owners <= 1;
}
