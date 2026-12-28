import { lisbonParts } from './lisbonParts';

/**
 * O instante de uma hora de Lisboa (mês de 1 a 12). Na hora que não existe (quando o
 * relógio avança) dá a seguinte; na que se repete (quando recua), a primeira.
 */
export function lisbonToDate(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
): Date {
  const wanted = Date.UTC(year, month - 1, day, hour, minute);
  // Lisboa está a 0 ou +1 de UTC: tenta-se com o fuso de cada palpite até bater
  let guess = wanted;
  for (let i = 0; i < 3; i++) {
    const parts = lisbonParts(new Date(guess));
    const seen = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
    );
    if (seen === wanted) break;
    guess += wanted - seen;
  }
  const earlier = guess - 3_600_000;
  const before = lisbonParts(new Date(earlier));
  if (
    Date.UTC(
      before.year,
      before.month - 1,
      before.day,
      before.hour,
      before.minute,
    ) === wanted
  )
    return new Date(earlier);
  return new Date(guess);
}
