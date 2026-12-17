// Um pedaço do que um cliente já pagou: as horas de um dia (local) e o dia em que as pagou
export type ClientPayment = {
  clientId: string;
  entryDay: string;
  paidAt: string;
  seconds: number;
};

export type PaymentEstimate = {
  // YYYY-MM-DD
  date: string;
  // Calculado pelos pagamentos anteriores do cliente (falso = sem histórico, o fim do mês seguinte)
  estimated: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const monthIndex = (day: string) =>
  Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;

// A mediana pesada pelas horas (o valor do meio contando cada segundo)
function weightedMedian(samples: { value: number; weight: number }[]): number {
  const sorted = [...samples].sort((a, b) => a.value - b.value);
  const total = sorted.reduce((sum, sample) => sum + sample.weight, 0);
  let seen = 0;
  for (const sample of sorted) {
    seen += sample.weight;
    if (seen >= total / 2) return sample.value;
  }
  return sorted[sorted.length - 1].value;
}

// Um dia de um mês (índice) com o dia limitado ao último do mês
function dayOfMonth(index: number, day: number): string {
  const year = Math.floor(index / 12);
  const month = index % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(year, month, Math.min(day, last))));
}

/** O último dia do mês seguinte ao do dia: quando as horas de um mês se pagam, sem mais nada. */
export function endOfNextMonth(day: string): string {
  return dayOfMonth(monthIndex(day) + 1, 31);
}

/**
 * Quando é que um cliente deve pagar à empresa as horas de um dia, pelos pagamentos anteriores dele:
 * um cliente mensal (`billingCycle` monthly) paga no dia do mês e tantos meses depois como costuma
 * (as medianas); um que paga as horas (`hours`) demora os dias que costuma desde as horas. Sem
 * histórico (ou sem cliente), o fim do mês seguinte. Puro: o histórico vem de fora.
 */
export function clientPaymentEstimator(
  history: ClientPayment[],
  cycles: Map<string, string>,
) {
  const byClient = new Map<string, ClientPayment[]>();
  for (const payment of history) {
    if (payment.seconds <= 0) continue;
    byClient.set(payment.clientId, [
      ...(byClient.get(payment.clientId) ?? []),
      payment,
    ]);
  }

  const rules = new Map<string, (entryDay: string) => string>();
  for (const [clientId, payments] of byClient) {
    if (cycles.get(clientId) === 'monthly') {
      const offset = weightedMedian(
        payments.map((payment) => ({
          value: monthIndex(payment.paidAt) - monthIndex(payment.entryDay),
          weight: payment.seconds,
        })),
      );
      const day = weightedMedian(
        payments.map((payment) => ({
          value: Number(payment.paidAt.slice(8, 10)),
          weight: payment.seconds,
        })),
      );
      rules.set(clientId, (entryDay) =>
        dayOfMonth(monthIndex(entryDay) + Math.max(0, offset), day),
      );
    } else {
      const lag = weightedMedian(
        payments.map((payment) => ({
          value: Math.max(
            0,
            Math.round(
              (toDate(payment.paidAt).getTime() -
                toDate(payment.entryDay).getTime()) /
                DAY_MS,
            ),
          ),
          weight: payment.seconds,
        })),
      );
      rules.set(clientId, (entryDay) =>
        iso(new Date(toDate(entryDay).getTime() + lag * DAY_MS)),
      );
    }
  }

  return (clientId: string | null, entryDay: string): PaymentEstimate => {
    const rule = clientId ? rules.get(clientId) : undefined;
    return rule
      ? { date: rule(entryDay), estimated: true }
      : { date: endOfNextMonth(entryDay), estimated: false };
  };
}
