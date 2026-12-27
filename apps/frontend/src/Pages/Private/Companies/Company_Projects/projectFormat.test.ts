import { describe, expect, it } from 'vitest';
import type { Project_State, Project_Task } from '../../../../Hooks/Projects/projectTypes';
import { columnTasks, dropPlacement, initials, isOverdue, statePhases } from './projectFormat';

const state = (id: string, phase: string | null = null): Project_State => ({
  id,
  name: id,
  group: 'started',
  color: 0,
  position: 0,
  phase,
});

const task = (id: string, position: number, number = 1): Project_Task =>
  ({ id, position, number, state: { id: 's', name: 's', group: 'started', color: 0 } }) as Project_Task;

describe('statePhases', () => {
  it('sem divisões não agrupa', () => {
    expect(statePhases([state('a'), state('b')])).toBeUndefined();
  });

  it('junta as seguidas com a mesma divisão', () => {
    const phases = statePhases([state('a', 'X'), state('b', 'X'), state('c'), state('d', 'X')]);
    expect(phases?.map((phase) => [phase.name, phase.states.map((s) => s.id)])).toEqual([
      ['X', ['a', 'b']],
      [null, ['c']],
      ['X', ['d']],
    ]);
  });
});

describe('dropPlacement', () => {
  const column = [task('a', 1), task('b', 2), task('c', 3)];

  it('no mesmo sítio não muda nada', () => {
    expect(dropPlacement(column, column[0], 'b')).toBeNull();
    expect(dropPlacement(column, column[2], null)).toBeNull();
  });

  it('entre duas fica a meio, com o vizinho de baixo', () => {
    expect(dropPlacement(column, column[2], 'b')).toEqual({ position: 1.5, beforeId: 'b', afterId: null });
  });

  it('no fim fica a seguir à última', () => {
    expect(dropPlacement(column, column[0], null)).toEqual({ position: 4, beforeId: null, afterId: 'c' });
    expect(dropPlacement([], task('x', 9), null)).toEqual({ position: 1, beforeId: null, afterId: null });
  });
});

describe('columnTasks', () => {
  it('pela posição', () => {
    const list = [task('b', 2), task('a', 1)];
    expect(columnTasks(list, 's').map((item) => item.id)).toEqual(['a', 'b']);
  });
});

describe('initials e isOverdue', () => {
  it('as iniciais do primeiro e do último nome', () => {
    expect(initials('Ana Maria Silva')).toBe('AS');
    expect(initials('tiago')).toBe('T');
  });

  it('atrasada só se estiver aberta', () => {
    const open = { dueDate: '2026-12-01', state: { id: 's', name: 's', group: 'started' as const, color: 0 } };
    expect(isOverdue(open, '2026-12-27')).toBe(true);
    expect(isOverdue({ ...open, state: { ...open.state, group: 'completed' } }, '2026-12-27')).toBe(false);
  });
});
