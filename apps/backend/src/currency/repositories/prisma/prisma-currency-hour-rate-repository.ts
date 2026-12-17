import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client/client';

/** As cotações de hora a hora das moedas do site (unidades por 1 USD). */
@Injectable()
export class PrismaCurrencyHourRateRepository {
  constructor(private readonly prisma: PrismaService) {}

  // A hora mais recente que já está guardada
  async latestHour(): Promise<Date | null> {
    const row = await this.prisma.currencyHourRate.findFirst({
      orderBy: { hour: 'desc' },
      select: { hour: true },
    });
    return row?.hour ?? null;
  }

  async hasHour(hour: Date) {
    return (await this.prisma.currencyHourRate.count({ where: { hour } })) > 0;
  }

  async findMany(hours: Date[], currencyIds: string[]) {
    if (!hours.length || !currencyIds.length) return [];
    return this.prisma.currencyHourRate.findMany({
      where: { hour: { in: hours }, currencyId: { in: currencyIds } },
    });
  }

  // A última hora guardada de cada dia (UTC) e de cada moeda, entre `from` (incluída) e
  // `until` (de fora): o conversor só lê essa nos valores sem hora própria, por isso não
  // se carregam as 24 de cada dia. Escolhida na base (`DISTINCT ON`): o `distinct` do
  // Prisma 7 traz as linhas todas e escolhe em memória.
  async findLastOfDays(from: Date, until: Date, currencyIds: string[]) {
    if (!currencyIds.length) return [];
    return this.prisma.$queryRaw<{ hour: Date; currencyId: string; rate: Prisma.Decimal }[]>`
      SELECT DISTINCT ON ((r."hour" AT TIME ZONE 'UTC')::date, r."currencyId")
             r."hour", r."currencyId", r."rate"
        FROM "CurrencyHourRate" r
       WHERE r."hour" >= ${from} AND r."hour" < ${until}
         AND r."currencyId" IN (${Prisma.join(currencyIds)})
       ORDER BY (r."hour" AT TIME ZONE 'UTC')::date, r."currencyId", r."hour" DESC`;
  }

  // Os dias (YYYY-MM-DD, UTC) entre os dois em que todas estas moedas têm pelo menos uma
  // hora (uma moeda nova, como a libra, faz faltar os dias que só têm as outras). Contado
  // na base: voltam só os dias, não as linhas.
  async daysWithRates(from: Date, until: Date, currencyIds: string[]) {
    if (!currencyIds.length) return new Set<string>();
    const rows = await this.prisma.$queryRaw<{ day: string }[]>`
      SELECT to_char((r."hour" AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') AS "day"
        FROM "CurrencyHourRate" r
       WHERE r."hour" >= ${from} AND r."hour" < ${until}
         AND r."currencyId" IN (${Prisma.join(currencyIds)})
       GROUP BY 1
      HAVING COUNT(DISTINCT r."currencyId") >= ${currencyIds.length}`;
    return new Set(rows.map((row) => row.day));
  }

  // O dia da primeira transação de um portefólio (de quem for): daí para cá
  // tem de haver cotações
  async firstPortfolioDay(): Promise<Date | null> {
    const row = await this.prisma.personalPortfolioTransaction.findFirst({
      orderBy: { date: 'asc' },
      select: { date: true },
    });
    return row?.date ?? null;
  }

  // Uma hora de uma vez; as que já lá estão ficam como estão
  async saveHour(hour: Date, rates: { currencyId: string; rate: number }[]) {
    await this.prisma.currencyHourRate.createMany({
      data: rates.map((row) => ({ hour, ...row })),
      skipDuplicates: true,
    });
  }
}
