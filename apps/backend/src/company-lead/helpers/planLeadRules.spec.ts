import { ForbiddenException } from '@nestjs/common';
import { compileRules, type RuleLike } from './leadRules';
import { planLeadRules } from './planLeadRules';
import { assertNoPersonalColumns } from './assertNoPersonalColumns';

const columns = [
  { key: 'status', label: 'Estado', type: 'text' as const, personal: false },
  { key: 'tel', label: 'Telefone', type: 'phone' as const, personal: true },
];
const rule = (id: string, extra: Partial<RuleLike> = {}): RuleLike => ({
  id,
  name: id,
  conditions: [{ column: 'status', op: 'in', values: ['Delivered'] }],
  fromStageIds: [],
  action: 'move',
  stageId: 'done',
  enabled: true,
  ...extra,
});
const lead = (id: string, stageId = 'entry', extra: Record<string, unknown> = {}) => ({
  id,
  rowKey: id,
  stageId,
  appliedRuleIds: [] as string[],
  archivedAt: null,
  ...extra,
});

describe('planLeadRules', () => {
  const now = new Date('2026-12-02T10:00:00Z');
  const delivered = { status: 'Delivered' };

  it('agrupa por automação, com as posições no fim da coluna e a vez ao atribuir', () => {
    const rules = compileRules(
      [
        rule('arch', { action: 'archive', stageId: null, fromStageIds: ['old'] }),
        rule('give', { action: 'assign', stageId: null, fromStageIds: ['entry'], assigneeIds: ['ana', 'rui'], assignCursor: 1 }),
        rule('move'),
      ],
      columns,
    );
    const plan = planLeadRules({
      leads: [
        lead('a', 'old'),
        lead('b'),
        lead('c'),
        lead('d'),
        lead('e', 'other'),
        lead('f', 'other'),
        lead('g', 'other', { archivedAt: now }),
        lead('h', 'other'),
      ],
      rules,
      values: new Map(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((k) => [k, delivered])),
      endOf: new Map([['done', 10]]),
      now,
    });
    expect([...plan.archive]).toEqual([['arch', ['a']]]);
    const assign = plan.assign.get('give')!;
    // A vez começa no 1 (rui) e volta ao 0
    expect([...assign.groups]).toEqual([
      ['rui', ['b', 'd']],
      ['ana', ['c']],
    ]);
    expect(assign.cursor).toBe(0);
    // A arquivada e a sem linha ficam de fora
    expect(plan.move.get('move')).toEqual({
      stageId: 'done',
      moves: [
        { id: 'e', position: 11, fromStageId: 'other' },
        { id: 'f', position: 12, fromStageId: 'other' },
      ],
    });
  });
});

describe('assertNoPersonalColumns', () => {
  it('recusa filtros e automações nas colunas pessoais e a pesquisa com colunas pessoais na origem', () => {
    expect(() => assertNoPersonalColumns({ filters: [{ column: 'status', op: 'empty' }] }, columns, 'filters')).not.toThrow();
    expect(() => assertNoPersonalColumns({ filters: [{ column: 'tel', op: 'empty' }] }, columns, 'rule')).toThrow(ForbiddenException);
    expect(() => assertNoPersonalColumns({ search: ' 912 ' }, columns, 'filters')).toThrow(ForbiddenException);
    expect(() => assertNoPersonalColumns({ search: ' ' }, columns, 'filters')).not.toThrow();
    expect(() => assertNoPersonalColumns({ search: '912', filters: [{ column: 'tel' }] }, [columns[0]], 'filters')).not.toThrow();
  });
});
