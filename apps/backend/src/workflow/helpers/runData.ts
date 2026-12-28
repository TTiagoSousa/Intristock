import { lisbonParts } from './schedule/lisbonParts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** O dia de hoje em Lisboa, `AAAA-MM-DD`. */
const lisbonDay = (date: Date) => {
  const parts = lisbonParts(date);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
};

/**
 * Os dados com que os passos de uma execução começam: os campos dos dados de uma
 * execução à mão ou de um subworkflow soltos (`{{x}}`), o que o gatilho trouxe (`issue`,
 * `item`, `task`…), o que a execução de cima já tinha (`seed`, num «Para cada»), a
 * própria execução (`run`, com o dia de hoje em Lisboa) e o gatilho todo em `trigger`.
 */
export function runData(
  run: {
    id: string;
    trigger: string;
    triggerData: unknown;
    seed?: unknown;
  },
  now = new Date(),
): Record<string, unknown> {
  const triggerData = isRecord(run.triggerData) ? run.triggerData : {};
  const fields = isRecord(triggerData.data) ? triggerData.data : {};
  const seed = isRecord(run.seed) ? run.seed : {};
  return {
    ...fields,
    ...triggerData,
    ...seed,
    run: {
      id: run.id,
      trigger: run.trigger,
      date: lisbonDay(now),
      now: now.toISOString(),
    },
    trigger: triggerData,
  };
}
