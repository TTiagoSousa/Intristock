import { BadRequestException } from '@nestjs/common';
import { parseLockDate } from './setCompanyLock';

describe('parseLockDate', () => {
  const now = new Date('2026-12-27T12:00:00Z');

  it('reabre com nulo ou vazio', () => {
    expect(parseLockDate(null, now)).toBeNull();
    expect(parseLockDate(undefined, now)).toBeNull();
    expect(parseLockDate('', now)).toBeNull();
  });

  it('aceita um dia até hoje', () => {
    expect(parseLockDate('2026-06-30', now)?.toISOString()).toBe('2026-06-30T00:00:00.000Z');
    expect(parseLockDate('2026-12-27', now)).not.toBeNull();
  });

  it('recusa dias inválidos e à frente', () => {
    expect(() => parseLockDate('2026-02-30', now)).toThrow(BadRequestException);
    expect(() => parseLockDate('30/06/2026', now)).toThrow(BadRequestException);
    expect(() => parseLockDate('2027-01-05', now)).toThrow(BadRequestException);
  });
});
