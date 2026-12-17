// A análise do total ao longo do tempo (dos pontos diários do resumo «desde sempre»): a rentabilidade de cada mês e de
// cada ano (a TWR encadeada, os depósitos não contam), as quedas desde o máximo e a exposição de hoje (por moeda, país
// e categoria) com o peso de cada ativo.

export type AnalysisPoint = {
  date: string;
  total: number;
  invested: number;
  twrPct: number | null;
};

export type ExposureHolding = {
  id: string;
  name: string;
  ticker: string | null;
  category: string;
  country: string | null;
  currency: string;
  value: number;
};

const round = (value: number) => Math.round(value * 100) / 100;
const index = (point: AnalysisPoint) => 1 + (point.twrPct ?? 0) / 100;
// Um ponto conta quando já há alguma coisa (os do início, a zero, ficam de fora)
const started = (point: AnalysisPoint) =>
  point.total !== 0 || point.invested !== 0;

/**
 * A rentabilidade de cada mês e de cada ano: o índice da TWR no último ponto dele sobre o do último ponto de antes.
 * Só a partir do primeiro mês com dinheiro.
 */
export function periodReturns(points: AnalysisPoint[]) {
  const firstIndex = points.findIndex(started);
  if (firstIndex < 0) return { months: [], years: [] };
  const live = points.slice(Math.max(0, firstIndex - 1));
  const lastOf = (length: number) => {
    const ends = new Map<string, number>();
    live.forEach((point, at) => ends.set(point.date.slice(0, length), at));
    return ends;
  };
  const build = (length: number) => {
    const result: { period: string; pct: number | null }[] = [];
    let previous: AnalysisPoint | null = null;
    for (const [period, at] of lastOf(length)) {
      const end = live[at];
      // O primeiro período parte do ponto antes do dinheiro entrar (a zero, índice 1)
      const base = previous ?? live[0];
      const pct =
        index(base) > 0 ? round((index(end) / index(base) - 1) * 100) : null;
      if (started(end) || previous) result.push({ period, pct });
      previous = end;
    }
    return result;
  };
  return { months: build(7), years: build(4) };
}

/**
 * As quedas: em cada ponto, quanto o índice da TWR está abaixo do máximo até aí (em %, ≤ 0), e a maior delas — de
 * que máximo, até que fundo e quando voltou ao máximo (nulo se ainda não voltou).
 */
export function drawdowns(points: AnalysisPoint[]) {
  const live = points.slice(Math.max(0, points.findIndex(started)));
  const series: { date: string; pct: number }[] = [];
  let peak = -Infinity;
  let peakDate = '';
  let worst: {
    pct: number;
    peakDate: string;
    troughDate: string;
    recoveredDate: string | null;
  } | null = null;
  let open: { pct: number; peakDate: string; troughDate: string } | null = null;
  for (const point of live) {
    const value = index(point);
    if (value >= peak) {
      if (
        open &&
        worst &&
        worst.peakDate === open.peakDate &&
        worst.recoveredDate === null
      )
        worst.recoveredDate = point.date;
      peak = value;
      peakDate = point.date;
      open = null;
      series.push({ date: point.date, pct: 0 });
      continue;
    }
    const pct = round((value / peak - 1) * 100);
    series.push({ date: point.date, pct });
    if (!open || pct < open.pct)
      open = { pct, peakDate, troughDate: point.date };
    if (!worst || pct < worst.pct) worst = { ...open, recoveredDate: null };
  }
  const days = (from: string, to: string) =>
    Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  return {
    series,
    current: series.at(-1)?.pct ?? 0,
    max: worst
      ? {
          ...worst,
          recoveryDays: worst.recoveredDate
            ? days(worst.troughDate, worst.recoveredDate)
            : null,
          lengthDays: days(worst.peakDate, worst.troughDate),
        }
      : null,
  };
}

/** A exposição de hoje: o valor e a parte de cada moeda, país e categoria, e de cada ativo (do maior). */
export function exposure(holdings: ExposureHolding[]) {
  const positive = holdings.filter((holding) => holding.value > 0);
  const total = positive.reduce((sum, holding) => sum + holding.value, 0);
  const group = (keyOf: (holding: ExposureHolding) => string) => {
    const groups = new Map<string, number>();
    for (const holding of positive)
      groups.set(
        keyOf(holding),
        (groups.get(keyOf(holding)) ?? 0) + holding.value,
      );
    return [...groups.entries()]
      .map(([key, value]) => ({
        key,
        value: round(value),
        pct: total ? round((value / total) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value);
  };
  // O país só conta nos títulos; a cripto e o dinheiro têm o grupo deles
  const countryKey = (holding: ExposureHolding) =>
    holding.category === 'securities'
      ? (holding.country ?? 'unknown')
      : holding.category === 'crypto' || holding.category === 'cash'
        ? holding.category
        : 'other';
  // O mesmo ativo em vários mercados é um só
  const assets = new Map<string, ExposureHolding>();
  for (const holding of positive) {
    const current = assets.get(holding.id);
    assets.set(
      holding.id,
      current ? { ...current, value: current.value + holding.value } : holding,
    );
  }
  return {
    total: round(total),
    byCurrency: group((holding) => holding.currency),
    byCountry: group(countryKey),
    byCategory: group((holding) => holding.category),
    holdings: [...assets.values()]
      .map((holding) => ({
        id: holding.id,
        name: holding.name,
        ticker: holding.ticker,
        category: holding.category,
        value: round(holding.value),
        pct: total ? round((holding.value / total) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value),
  };
}
