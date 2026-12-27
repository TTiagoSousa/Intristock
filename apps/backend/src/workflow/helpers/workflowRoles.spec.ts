import {
  leavesWithoutOwner,
  resolveWorkflowRole,
  workflowRoleAllows,
} from './workflowRoles';

describe('workflowRoles', () => {
  it('o dono da empresa e quem gere contam como owner', () => {
    expect(resolveWorkflowRole(true, false, null)).toBe('owner');
    expect(resolveWorkflowRole(false, true, 'viewer')).toBe('owner');
  });

  it('os outros têm o papel da lista ou nenhum', () => {
    expect(resolveWorkflowRole(false, false, 'runner')).toBe('runner');
    expect(resolveWorkflowRole(false, false, null)).toBeNull();
    expect(resolveWorkflowRole(false, false, 'admin')).toBeNull();
  });

  it('cada papel chega ao que deve', () => {
    expect(workflowRoleAllows('viewer', 'view')).toBe(true);
    expect(workflowRoleAllows('viewer', 'history')).toBe(false);
    expect(workflowRoleAllows('runner', 'run')).toBe(true);
    expect(workflowRoleAllows('runner', 'edit')).toBe(false);
    expect(workflowRoleAllows('editor', 'edit')).toBe(true);
    expect(workflowRoleAllows('editor', 'owner')).toBe(false);
    expect(workflowRoleAllows('owner', 'owner')).toBe(true);
    expect(workflowRoleAllows(null, 'view')).toBe(false);
  });

  it('o último owner não sai nem deixa de o ser', () => {
    expect(leavesWithoutOwner('owner', null, 1)).toBe(true);
    expect(leavesWithoutOwner('owner', 'editor', 1)).toBe(true);
    expect(leavesWithoutOwner('owner', 'editor', 2)).toBe(false);
    expect(leavesWithoutOwner('owner', 'owner', 1)).toBe(false);
    expect(leavesWithoutOwner('viewer', null, 1)).toBe(false);
  });
});
