import { intervalMs } from './intervalMs';
import { nextScheduleRun } from './nextScheduleRun';
import { parseCron } from './parseCron';
import { MAX_LATE_MS, planScheduleTick } from './planScheduleTick';

describe('horários dos gatilhos', () => {
  it('lê o cron: nomes, listas, intervalos e passos', () => {
    expect(parseCron('*/15 9-17 * * mon-fri')).not.toBeNull();
    expect(parseCron('0 0 1 jan *')).not.toBeNull();
    expect(parseCron('0 0 * * 7')).not.toBeNull();
    expect(parseCron('60 * * * *')).toBeNull();
    expect(parseCron('* * *')).toBeNull();
    expect(parseCron('')).toBeNull();
  });

  it('a próxima volta semanal à hora de Lisboa (inverno, UTC+0)', () => {
    // quarta-feira, 7 jan 2026, 10:00 UTC = 10:00 em Lisboa
    const after = new Date('2026-01-07T10:00:00Z');
    // às segundas às 09:00 → segunda, 12 jan
    expect(
      nextScheduleRun(
        { mode: 'weekly', days: [0], times: ['09:00'] },
        after,
      )?.toISOString(),
    ).toBe('2026-01-12T09:00:00.000Z');
    // todos os dias às 09:00 e 18:30 → hoje às 18:30
    expect(
      nextScheduleRun(
        { mode: 'weekly', days: [], times: ['09:00', '18:30'] },
        after,
      )?.toISOString(),
    ).toBe('2026-01-07T18:30:00.000Z');
  });

  it('a próxima volta no verão (UTC+1)', () => {
    const after = new Date('2026-07-01T07:00:00Z'); // 08:00 em Lisboa
    expect(
      nextScheduleRun(
        { mode: 'weekly', days: [], times: ['09:00'] },
        after,
      )?.toISOString(),
    ).toBe('2026-07-01T08:00:00.000Z');
  });

  it('a próxima volta de um cron', () => {
    const after = new Date('2026-01-07T10:00:00Z');
    expect(
      nextScheduleRun(
        { mode: 'cron', cron: '30 8 1 * *' },
        after,
      )?.toISOString(),
    ).toBe('2026-02-01T08:30:00.000Z');
    expect(nextScheduleRun({ mode: 'cron', cron: 'nada' }, after)).toBeNull();
  });

  it('o intervalo tem limites', () => {
    expect(intervalMs({ amount: 2, unit: 'hours' })).toBe(7_200_000);
    expect(intervalMs({ amount: 1, unit: 'minutes' })).toBeNull();
    expect(intervalMs({ amount: 0, unit: 'days' })).toBeNull();
    expect(intervalMs({ amount: 1, unit: 'semanas' })).toBeNull();
  });

  it('uma volta do agendador: calcula, espera, corre e salta as atrasadas', () => {
    const now = new Date('2026-01-07T10:00:00Z');
    const next = (after: Date) => new Date(after.getTime() + 3_600_000);
    expect(planScheduleTick(null, now, next)).toEqual({
      fire: false,
      next: new Date('2026-01-07T11:00:00Z'),
      missed: false,
    });
    const ahead = new Date('2026-01-07T10:30:00Z');
    expect(planScheduleTick(ahead, now, next)).toEqual({
      fire: false,
      next: ahead,
      missed: false,
    });
    expect(
      planScheduleTick(new Date('2026-01-07T09:59:00Z'), now, next),
    ).toMatchObject({
      fire: true,
      missed: false,
    });
    const late = new Date(now.getTime() - MAX_LATE_MS - 1);
    expect(planScheduleTick(late, now, next)).toMatchObject({
      fire: false,
      missed: true,
    });
  });
});
