// O crescimento do total em três janelas (desde o início, este ano, o último mês), tirado dos pontos diários do resumo
// «desde sempre»: a TWR acumulada encadeia-se (a de uma janela é o fim sobre o princípio) e o ganho é o que o valor
// mudou menos o dinheiro que entrou ou saiu nela.

export type GrowthPoint = {
  date: string;
  total: number;
  invested: number;
  twrPct: number | null;
};

export type GrowthWindow = {
  // O dia de partida (o último ponto antes da janela) e o valor nele
  from: string;
  startValue: number;
  value: number;
  // O que entrou menos o que saiu na janela
  flows: number;
  gain: number;
  twrPct: number | null;
};

const round = (value: number) => Math.round(value * 100) / 100;

/** A janela que começa a `start` (YYYY-MM-DD): do último ponto antes dele até ao último ponto. */
export function growthWindow(
  points: GrowthPoint[],
  start: string | null,
): GrowthWindow | null {
  const last = points.at(-1);
  if (!last) return null;
  const base =
    (start ? points.filter((point) => point.date < start).at(-1) : null) ??
    points[0];
  const flows = last.invested - base.invested;
  const gain = last.total - base.total - flows;
  const startIndex = base.twrPct === null ? null : 1 + base.twrPct / 100;
  const endIndex = last.twrPct === null ? null : 1 + last.twrPct / 100;
  return {
    from: base.date,
    startValue: round(base.total),
    value: round(last.total),
    flows: round(flows),
    gain: round(gain),
    twrPct:
      startIndex && startIndex > 0 && endIndex !== null
        ? round((endIndex / startIndex - 1) * 100)
        : null,
  };
}

/** Desde o início, este ano (desde 1 de janeiro) e o último mês (desde o mesmo dia do mês passado). */
export function summarizeGrowth(points: GrowthPoint[], today = new Date()) {
  const year = `${today.getUTCFullYear()}-01-01`;
  // A 31 de março, o último mês começa a 28 (ou 29) de fevereiro
  const lastOfPrevious = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0),
  ).getUTCDate();
  const month = new Date(
    Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth() - 1,
      Math.min(today.getUTCDate(), lastOfPrevious),
    ),
  );
  return {
    all: growthWindow(points, null),
    year: growthWindow(points, year),
    month: growthWindow(points, month.toISOString().slice(0, 10)),
  };
}
