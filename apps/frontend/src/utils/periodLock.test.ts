import { describe, expect, it } from 'vitest';
import { isInLockedPeriod } from './periodLock';

describe('isInLockedPeriod', () => {
  it('sem fecho nada está fechado', () => {
    expect(isInLockedPeriod('2020-01-01', null)).toBe(false);
    expect(isInLockedPeriod(null, '2026-06-30')).toBe(false);
  });

  it('o dia do fecho e os de antes estão fechados', () => {
    expect(isInLockedPeriod('2026-06-30', '2026-06-30T00:00:00.000Z')).toBe(true);
    expect(isInLockedPeriod('2026-01-15T10:00:00.000Z', '2026-06-30')).toBe(true);
  });

  it('o dia a seguir está aberto', () => {
    expect(isInLockedPeriod('2026-07-01', '2026-06-30')).toBe(false);
  });
});
