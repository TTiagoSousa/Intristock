// O uso de uma máquina face à vida útil em horas: quanto já gastou, quanto falta e
// quanto custou. Puro, para a página do ativo e os testes.

export interface AssetUsageSummary {
  hoursUsed: number;
  // Null sem vida útil em horas
  usefulLifeHours: number | null;
  // As horas que faltam (nunca abaixo de 0) e a % já gasta
  hoursLeft: number | null;
  usedPct: number | null;
  // Passou da vida útil
  overLife: boolean;
  costPerHour: number | null;
  // As horas usadas × o custo por hora (o desgaste já consumido)
  costConsumed: number | null;
}

export function summarizeAssetUsage(
  hoursUsed: number,
  usefulLifeHours: number | null,
  costPerHour: number | null,
): AssetUsageSummary {
  const used = Number(Math.max(0, hoursUsed).toFixed(2));
  const life = usefulLifeHours && usefulLifeHours > 0 ? usefulLifeHours : null;

  return {
    hoursUsed: used,
    usefulLifeHours: life,
    hoursLeft:
      life === null ? null : Number(Math.max(0, life - used).toFixed(2)),
    usedPct: life === null ? null : Number(((used / life) * 100).toFixed(1)),
    overLife: life !== null && used > life,
    costPerHour,
    costConsumed:
      costPerHour === null ? null : Number((used * costPerHour).toFixed(2)),
  };
}
