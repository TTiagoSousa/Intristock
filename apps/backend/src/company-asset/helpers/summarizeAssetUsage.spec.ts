import { summarizeAssetUsage } from './summarizeAssetUsage';

describe('summarizeAssetUsage', () => {
  it('conta as horas que faltam, a % e o custo consumido', () => {
    expect(summarizeAssetUsage(250, 1000, 0.8)).toEqual({
      hoursUsed: 250,
      usefulLifeHours: 1000,
      hoursLeft: 750,
      usedPct: 25,
      overLife: false,
      costPerHour: 0.8,
      costConsumed: 200,
    });
  });

  it('passada a vida útil, faltam 0 horas e avisa', () => {
    const summary = summarizeAssetUsage(1201, 1000, 1);
    expect(summary.hoursLeft).toBe(0);
    expect(summary.overLife).toBe(true);
    expect(summary.usedPct).toBe(120.1);
    expect(summary.costConsumed).toBe(1201);
  });

  it('sem vida útil em horas, só as horas usadas', () => {
    expect(summarizeAssetUsage(12.345, null, null)).toEqual({
      hoursUsed: 12.35,
      usefulLifeHours: null,
      hoursLeft: null,
      usedPct: null,
      overLife: false,
      costPerHour: null,
      costConsumed: null,
    });
  });
});
