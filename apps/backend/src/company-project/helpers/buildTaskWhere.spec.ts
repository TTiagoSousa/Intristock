import { buildTaskWhere } from './buildTaskWhere';

describe('buildTaskWhere', () => {
  it('sem filtros, só o projeto', () => {
    expect(buildTaskWhere('p1', {})).toEqual({ projectId: 'p1' });
  });

  it('junta os filtros pedidos', () => {
    expect(
      buildTaskWhere('p1', {
        stateId: 's1',
        priority: 'high',
        label: 'bug',
        moduleId: 'm1',
        assigneeId: 'u1',
      }),
    ).toEqual({
      projectId: 'p1',
      stateId: 's1',
      priority: 'high',
      labels: { has: 'bug' },
      modules: { some: { moduleId: 'm1' } },
      assigneeId: 'u1',
    });
  });

  it('"none" é sem responsável e sem ciclo', () => {
    expect(
      buildTaskWhere('p1', { assigneeId: 'none', cycleId: 'none' }),
    ).toEqual({
      projectId: 'p1',
      assigneeId: null,
      cycleId: null,
    });
  });

  it('uma chave ou um número procura pelo número e pelo texto', () => {
    const where = buildTaskWhere('p1', { search: 'APP-7' });
    expect(where.OR).toEqual([
      { number: 7 },
      { title: { contains: 'APP-7', mode: 'insensitive' } },
      { description: { contains: 'APP-7', mode: 'insensitive' } },
    ]);
    expect(buildTaskWhere('p1', { search: '12' }).OR?.[0]).toEqual({
      number: 12,
    });
  });

  it('o resto procura no título e na descrição', () => {
    expect(buildTaskWhere('p1', { search: '  login ' }).OR).toEqual([
      { title: { contains: 'login', mode: 'insensitive' } },
      { description: { contains: 'login', mode: 'insensitive' } },
    ]);
  });
});
