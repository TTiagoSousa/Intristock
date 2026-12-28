import { retryPlan } from './retryPlan';

describe('novas tentativas', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  it('espera o tempo dado e dobra a cada uma, até às tentativas pedidas', () => {
    const config = { retries: 3, retryMinutes: 5 };
    expect(retryPlan(config, 1, now)?.toISOString()).toBe(
      '2026-01-01T00:05:00.000Z',
    );
    expect(retryPlan(config, 2, now)?.toISOString()).toBe(
      '2026-01-01T00:10:00.000Z',
    );
    expect(retryPlan(config, 3, now)?.toISOString()).toBe(
      '2026-01-01T00:20:00.000Z',
    );
    expect(retryPlan(config, 4, now)).toBeNull();
  });
  it('sem retries não volta a tentar; nunca mais de 5', () => {
    expect(retryPlan({}, 1, now)).toBeNull();
    expect(retryPlan({ retries: 50 }, 6, now)).toBeNull();
    expect(retryPlan({ retries: 50 }, 5, now)).not.toBeNull();
  });
});
