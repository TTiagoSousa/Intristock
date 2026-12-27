import { summarizeSoftwareOverview } from './summarizeSoftwareOverview';

const today = new Date('2026-12-27T10:00:00Z');
const saas = { id: 'l1', name: 'SaaS', color: 1 };

const software = [
  {
    id: 'a',
    name: 'Alpha',
    slug: 'alpha',
    kind: 'web',
    status: 'live',
    color: 0,
    launchedAt: new Date('2026-01-10T00:00:00Z'),
    labels: [saas],
  },
  {
    id: 'b',
    name: 'Beta',
    slug: 'beta',
    kind: 'mobile',
    status: 'development',
    color: 2,
    launchedAt: new Date('2027-02-01T00:00:00Z'),
    labels: [],
  },
  {
    id: 'c',
    name: 'Gamma',
    slug: 'gamma',
    kind: 'api',
    status: 'discontinued',
    color: 3,
    launchedAt: new Date('2027-01-01T00:00:00Z'),
    labels: [saas],
  },
];

const payment = (
  softwareId: string,
  paymentType: string,
  amount: number,
  date: string,
  exchangeRate = 1,
) => ({
  softwareId,
  paymentType,
  status: 'completed',
  amount,
  exchangeRate,
  paymentDate: new Date(`${date}T00:00:00Z`),
  softwareCategory: null,
});

describe('summarizeSoftwareOverview', () => {
  const result = summarizeSoftwareOverview(
    software,
    [
      payment('a', 'receive', 500, '2026-12-01'),
      payment('a', 'pay', 100, '2026-11-15'),
      payment('b', 'pay', 50, '2026-12-05', 2),
      { ...payment('c', 'receive', 999, '2026-12-05'), status: 'draft' },
    ],
    [saas, { id: 'l2', name: 'Interno', color: 4 }],
    { months: 3, today },
    [
      { softwareId: 'b', kind: 'issue', status: 'todo' },
      { softwareId: 'b', kind: 'pull', status: 'review' },
      { softwareId: 'a', kind: 'issue', status: 'in_progress' },
    ],
  );

  it('conta cada estado e soma os concluídos de todos', () => {
    expect(result.counts.total).toBe(3);
    expect(result.counts.byStatus).toMatchObject({
      live: 1,
      development: 1,
      discontinued: 1,
      idea: 0,
    });
    expect(result.totals).toEqual({
      costs: 200,
      income: 500,
      net: 300,
      count: 3,
    });
    expect(result.byMonth.map((row) => row.month)).toEqual([
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
  });

  it('ordena pelo líquido, do melhor ao pior', () => {
    expect(result.ranking.map((row) => [row.id, row.net, row.count])).toEqual([
      ['a', 400, 2],
      ['c', 0, 0],
      ['b', -100, 1],
    ]);
  });

  it('os lançamentos que vêm, sem os descontinuados', () => {
    expect(result.upcoming).toEqual([
      expect.objectContaining({
        id: 'b',
        launchedAt: '2027-02-01',
        days: 36,
      }),
    ]);
  });

  it('cada etiqueta com os seus, e os sem etiqueta à parte', () => {
    expect(result.labels).toEqual([
      expect.objectContaining({ id: 'l1', count: 2, net: 400 }),
      expect.objectContaining({ id: 'l2', count: 0, net: 0 }),
    ]);
    expect(result.unlabelled).toEqual({
      count: 1,
      costs: 100,
      income: 0,
      net: -100,
    });
  });

  it('as abertas no GitHub por software, as de mais primeiro', () => {
    expect(result.issues).toEqual([
      expect.objectContaining({
        id: 'b',
        open: 2,
        issues: 1,
        pulls: 1,
        byStatus: { todo: 1, review: 1 },
      }),
      expect.objectContaining({ id: 'a', open: 1 }),
    ]);
  });
});
