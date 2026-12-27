/** Hoje, à meia-noite UTC (as datas das faturas são dias sem hora). */
export function todayUtc(now = new Date()) {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}
