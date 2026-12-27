/**
 * O fecho de períodos (`Company.lockedUntil`): uma data (sem hora ou com) cai num período fechado
 * se o dia dela for o do fecho ou antes. Compara os dias em texto (`YYYY-MM-DD`), como o backend.
 */
export const isInLockedPeriod = (date: string | null | undefined, lockedUntil: string | null | undefined) =>
  Boolean(date && lockedUntil && date.slice(0, 10) <= lockedUntil.slice(0, 10));
