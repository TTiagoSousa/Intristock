import { consolidateGroup, groupNameKey } from './consolidateGroup';

const companies = [
  { id: 'mae', name: 'Grupo Sousa, S.A.' },
  { id: 'fr', name: 'Sousa França' },
];
const months = ['2026-01', '2026-02'];
// A filial fecha em dólares: 1 USD = 0,5 da mãe
const convert = (value: number, companyId: string) =>
  companyId === 'fr' ? value * 0.5 : value;

describe('groupNameKey', () => {
  it('ignora acentos, maiúsculas e pontuação', () => {
    expect(groupNameKey('Sousa  França!')).toBe(groupNameKey('sousa franca'));
    expect(groupNameKey(null)).toBe('');
  });
});

describe('consolidateGroup', () => {
  it('soma cada empresa e o grupo na moeda da mãe', () => {
    const result = consolidateGroup(
      companies,
      months,
      [
        {
          companyId: 'mae',
          day: '2026-01-10',
          paymentType: 'receive',
          value: 100,
        },
        { companyId: 'mae', day: '2026-02-03', paymentType: 'pay', value: 40 },
        {
          companyId: 'fr',
          day: '2026-01-20',
          paymentType: 'receive',
          value: 200,
        },
        { companyId: 'fr', day: '2026-01-21', paymentType: 'pay', value: 50 },
        // Fora dos meses e as transferências não contam
        {
          companyId: 'fr',
          day: '2025-12-31',
          paymentType: 'receive',
          value: 999,
        },
        {
          companyId: 'mae',
          day: '2026-01-05',
          paymentType: 'transfer',
          value: 999,
        },
      ],
      convert,
    );

    expect(result.companies[1].months[0]).toEqual({
      month: '2026-01',
      receive: 100,
      pay: 25,
      net: 75,
    });
    expect(result.months).toEqual([
      { month: '2026-01', receive: 200, pay: 25, net: 175 },
      { month: '2026-02', receive: 0, pay: 40, net: -40 },
    ]);
    expect(result.totals).toEqual({ receive: 200, pay: 65, net: 135 });
  });

  it('tira os pagamentos entre empresas do grupo (pelo nome do fornecedor ou da plataforma)', () => {
    const result = consolidateGroup(
      companies,
      months,
      [
        // A mãe paga à filial e a filial recebe da mãe: os dois lados saem
        {
          companyId: 'mae',
          day: '2026-01-10',
          paymentType: 'pay',
          value: 300,
          supplierName: 'SOUSA FRANCA',
        },
        {
          companyId: 'fr',
          day: '2026-01-11',
          paymentType: 'receive',
          value: 600,
          supplierName: 'Casa-mãe',
          platformName: 'Grupo Sousa SA',
        },
        // Um fornecedor com o nome da própria empresa não é do grupo
        {
          companyId: 'mae',
          day: '2026-01-12',
          paymentType: 'pay',
          value: 10,
          supplierName: 'Grupo Sousa SA',
        },
      ],
      convert,
    );

    expect(result.totals).toEqual({ receive: 0, pay: 10, net: -10 });
    expect(result.companies[0].excluded).toEqual({
      count: 1,
      receive: 0,
      pay: 300,
    });
    expect(result.companies[1].excluded).toEqual({
      count: 1,
      receive: 300,
      pay: 0,
    });
  });
});
