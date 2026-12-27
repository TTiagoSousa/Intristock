// O mapa de amortizações de um ativo: quanto amortiza cada ano, o acumulado e o
// valor contabilístico no fim dele. Puro, para o mesmo cálculo servir a página do
// ativo e os testes.

interface ScheduleAsset {
  // Decimal do Prisma ou número: converte-se com `Number`
  acquisitionValue: unknown;
  acquisitionDate: Date;
  depreciationRate: unknown;
  residualValue: unknown;
  disposedAt: Date | null;
}

export interface DepreciationScheduleRow {
  year: number;
  // Os meses que contam nesse ano (12, ou menos no da compra e no da saída)
  months: number;
  // O valor contabilístico no início do ano
  opening: number;
  charge: number;
  accumulated: number;
  // O valor contabilístico no fim do ano
  closing: number;
  // O ano ainda não chegou ao fim (o de hoje e os seguintes são a previsão)
  projected: boolean;
}

export interface DepreciationSchedule {
  // O que se amortiza: o valor menos o residual
  depreciable: number;
  // A quota de um ano inteiro: o amortizável × a taxa
  annualCharge: number;
  rows: DepreciationScheduleRow[];
}

// Um ativo com uma taxa muito pequena não enche o ecrã com séculos
const MAX_YEARS = 100;

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Quotas constantes (linha reta) com a taxa anual do ativo sobre o valor menos
 * o residual, por duodécimos: no ano da compra contam os meses desde o da compra
 * (inclusive); no da saída (abate ou venda), os meses antes do dela. Acaba quando
 * o acumulado chega ao amortizável (o valor contabilístico ao residual) ou na saída.
 * A última quota leva o que falta, para o acumulado fechar ao cêntimo.
 */
export function buildDepreciationSchedule(
  asset: ScheduleAsset,
  today: Date = new Date(),
): DepreciationSchedule {
  const value = Number(asset.acquisitionValue);
  const rate = Number(asset.depreciationRate) / 100;
  const residual =
    asset.residualValue === null || asset.residualValue === undefined
      ? 0
      : Number(asset.residualValue);
  const depreciable = round2(Math.max(0, value - residual));
  const annualCharge = round2(depreciable * rate);

  if (depreciable <= 0 || rate <= 0) {
    return { depreciable, annualCharge, rows: [] };
  }

  const startYear = asset.acquisitionDate.getUTCFullYear();
  const startMonth = asset.acquisitionDate.getUTCMonth();
  const endYear = asset.disposedAt?.getUTCFullYear() ?? null;
  const endMonth = asset.disposedAt?.getUTCMonth() ?? 0;
  const currentYear = today.getUTCFullYear();

  const rows: DepreciationScheduleRow[] = [];
  let accumulated = 0;

  for (let year = startYear; year < startYear + MAX_YEARS; year += 1) {
    if (endYear !== null && year > endYear) break;
    if (accumulated >= depreciable) break;

    const from = year === startYear ? startMonth : 0;
    const to = endYear !== null && year === endYear ? endMonth : 12;
    const months = Math.max(0, to - from);

    const opening = round2(value - accumulated);
    const charge = round2(
      Math.min(depreciable - accumulated, (depreciable * rate * months) / 12),
    );
    accumulated = round2(accumulated + charge);

    rows.push({
      year,
      months,
      opening,
      charge,
      accumulated,
      closing: round2(value - accumulated),
      projected: year >= currentYear,
    });
  }

  return { depreciable, annualCharge, rows };
}
