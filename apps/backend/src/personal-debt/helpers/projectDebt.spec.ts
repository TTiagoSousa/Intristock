import { projectDebt } from './projectDebt';

describe('projectDebt', () => {
  it('sem prestação não acaba', () => {
    expect(projectDebt(1000, null, 5, '2026-12')).toEqual({ balances: [], endMonth: null });
    expect(projectDebt(1000, 0, 5, '2026-12')).toEqual({ balances: [], endMonth: null });
  });

  it('já paga: acaba no mês de partida', () => {
    expect(projectDebt(0, 100, 5, '2026-12')).toEqual({ balances: [], endMonth: '2026-12' });
    expect(projectDebt(0, null, null, '2026-12')).toEqual({ balances: [], endMonth: '2026-12' });
  });

  it('sem juros: abate a prestação todos os meses, o primeiro é o atual', () => {
    // 1000 a 250/mês: dez, jan, fev, mar
    expect(projectDebt(1000, 250, null, '2026-12')).toEqual({ balances: [750, 500, 250, 0], endMonth: '2027-03' });
  });

  it('a última prestação só paga o que falta', () => {
    expect(projectDebt(1000, 300, 0, '2026-01')).toEqual({ balances: [700, 400, 100, 0], endMonth: '2026-04' });
  });

  it('com juros: cada prestação paga primeiro os juros do mês à TAN', () => {
    // 12 % ao ano = 1 % ao mês: 1000 × 1,01 − 510 = 500; 500 × 1,01 − 510 < 0 → 0
    const result = projectDebt(1000, 510, 12, '2026-01');
    expect(result.balances).toHaveLength(2);
    expect(result.balances[0]).toBeCloseTo(500, 9);
    expect(result.balances[1]).toBe(0);
    expect(result.endMonth).toBe('2026-02');
  });

  it('se a prestação não chega para os juros, não acaba', () => {
    // 1200 a 12 %: 12 de juros por mês
    expect(projectDebt(1200, 12, 12, '2026-01')).toEqual({ balances: [], endMonth: null });
    expect(projectDebt(1200, 11, 12, '2026-01')).toEqual({ balances: [], endMonth: null });
  });

  it('não projeta mais de 50 anos', () => {
    const result = projectDebt(1_000_000, 1, 0, '2026-01');
    expect(result.balances).toHaveLength(600);
    expect(result.endMonth).toBeNull();
  });

  it('um crédito à habitação típico acaba no prazo da prestação calculada', () => {
    // 100 000 a 3 % em 30 anos: prestação = P r / (1 − (1 + r)^−n), r = 0,25 %, n = 360
    const r = 0.03 / 12;
    const installment = (100_000 * r) / (1 - (1 + r) ** -360);
    // Arredondada ao cêntimo para cima, acaba no mês 360 (dez 2056 a partir de jan 2027)
    const result = projectDebt(100_000, Math.ceil(installment * 100) / 100, 3, '2027-01');
    expect(result.balances).toHaveLength(360);
    expect(result.endMonth).toBe('2056-12');
  });
});
