// O dia de um movimento nas mensagens (as datas do stock são dias, em UTC): 2026-03-14
export function formatStockDay(day: Date) {
  return day.toISOString().slice(0, 10);
}
