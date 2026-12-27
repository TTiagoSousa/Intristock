import { ConflictException } from '@nestjs/common';
import { planPaymentUnsettle } from './planPaymentUnsettle';

const none = {
  settlement: null,
  payout: null,
  memberIncome: null,
  expense: null,
};

describe('planPaymentUnsettle (um pagamento concluído que deixa de o estar)', () => {
  it('sem nada ligado, não desfaz nada', () => {
    expect(planPaymentUnsettle(none, 'me')).toEqual({
      settlement: undefined,
      payout: undefined,
      deleteIncomeIds: [],
      unlinkExpenseId: undefined,
    });
  });

  it('a liquidação do banco de horas sai (com o cliente para o trinco)', () => {
    const plan = planPaymentUnsettle(
      { ...none, settlement: { id: 's1', clientId: 'c1' } },
      'me',
    );
    expect(plan.settlement).toEqual({ id: 's1', clientId: 'c1' });
  });

  it('o payout sai e o ganho dele também, se for de quem desfaz', () => {
    const plan = planPaymentUnsettle(
      {
        ...none,
        payout: {
          id: 'p1',
          personId: 'per1',
          personalIncome: { id: 'i1', userId: 'me' },
        },
      },
      'me',
    );
    expect(plan.payout).toEqual({ id: 'p1', personId: 'per1' });
    expect(plan.deleteIncomeIds).toEqual(['i1']);
  });

  it('o ganho do payout de outra pessoa fica com ela (como no apagar)', () => {
    const plan = planPaymentUnsettle(
      {
        ...none,
        payout: {
          id: 'p1',
          personId: 'per1',
          personalIncome: { id: 'i1', userId: 'other' },
        },
      },
      'me',
    );
    expect(plan.payout).toEqual({ id: 'p1', personId: 'per1' });
    expect(plan.deleteIncomeIds).toEqual([]);
  });

  it('o ganho de quem se pagou a si próprio sai (voltar a concluir põe-no outra vez)', () => {
    const plan = planPaymentUnsettle(
      { ...none, memberIncome: { id: 'i2', userId: 'me' } },
      'me',
    );
    expect(plan.deleteIncomeIds).toEqual(['i2']);
  });

  it('recusa (409) se outro membro já o confirmou nos ganhos dele', () => {
    expect(() =>
      planPaymentUnsettle(
        { ...none, memberIncome: { id: 'i2', userId: 'other' } },
        'me',
      ),
    ).toThrow(ConflictException);
  });

  it('a despesa pessoal «da empresa» fica, sem a ligação', () => {
    expect(
      planPaymentUnsettle({ ...none, expense: { id: 'e1' } }, 'me')
        .unlinkExpenseId,
    ).toBe('e1');
  });
});
