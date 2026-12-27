import { ConflictException } from '@nestjs/common';
import { assertPeriodOpen } from './assertPeriodOpen';

const dbWith = (lockedUntil: Date | null) =>
  ({ company: { findUnique: jest.fn().mockResolvedValue({ lockedUntil }) } }) as never;

describe('assertPeriodOpen', () => {
  it('deixa tudo sem período fechado', async () => {
    await expect(assertPeriodOpen(dbWith(null), 'c', [new Date('2020-01-01')])).resolves.toBeUndefined();
  });

  it('recusa o próprio dia do fecho e os de antes', async () => {
    const db = dbWith(new Date('2026-06-30T00:00:00Z'));
    await expect(assertPeriodOpen(db, 'c', ['2026-06-30'])).rejects.toBeInstanceOf(ConflictException);
    await expect(assertPeriodOpen(db, 'c', [new Date('2026-01-15T10:00:00Z')])).rejects.toMatchObject({
      response: { code: 'PERIOD_LOCKED', lockedUntil: '2026-06-30' },
    });
  });

  it('deixa o dia a seguir e ignora as datas vazias', async () => {
    const db = dbWith(new Date('2026-06-30T00:00:00Z'));
    await expect(assertPeriodOpen(db, 'c', ['2026-07-01', null, undefined])).resolves.toBeUndefined();
  });

  it('uma mudança recusa se a data de antes ou a de depois estiver fechada', async () => {
    const db = dbWith(new Date('2026-06-30T00:00:00Z'));
    await expect(assertPeriodOpen(db, 'c', ['2026-07-10', '2026-06-01'])).rejects.toBeInstanceOf(ConflictException);
    await expect(assertPeriodOpen(db, 'c', ['2026-06-01', '2026-07-10'])).rejects.toBeInstanceOf(ConflictException);
  });
});
