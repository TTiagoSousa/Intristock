import { latestRateHour } from 'src/currency/helpers/latestRateHour';
import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { BrokerConnection, PersonalPortfolio, Prisma } from 'src/generated/prisma/client/client';
import {
  BrokerConnectionData,
  BrokerConnectionUpdate,
  BrokerConnectionView,
  GoodsAssetData,
  ImportedTransactionData,
  InstrumentClose,
  MarketAssetData,
  PersonalPortfolioRepository,
  PortfolioTransactionFilters,
  PortfolioTransactionListItem,
  PortfolioCurrency,
  PortfolioTransactionData,
  PortfolioTransactionWithRefs,
  PortfolioWithCount,
} from '../personal-portfolio-repository';

const CURRENCY = {
  select: { id: true, name: true, shortCode: true, symbol: true, rate: true },
};

// As listas e as contas não levam o relatório dos preços (pode ter dezenas de anúncios)
const NO_REPORT = { valuationReport: true } as const;

// A chave do AppSetting com o cursor das ordens e dos dividendos saltados de uma ligação
const skippedSinceKey = (connectionId: string) => `broker.${connectionId}.skippedSince`;

const TRANSACTION_INCLUDE = {
  asset: {
    // O ticker, o ISIN e o país servem às posições, à análise e aos impostos
    select: { id: true, name: true, assetClass: true, subClass: true, ticker: true, isin: true, country: true },
  },
  currency: CURRENCY,
  bankAccount: { select: { id: true, name: true } },
  // Gravada pela conta poupança: o período e o estado dele (auto, corrigido)
  savingsPeriod: { select: { id: true, kind: true, status: true } },
  instrument: {
    select: {
      id: true,
      symbol: true,
      quote: true,
      source: true,
      type: true,
      priceInstrument: { select: { id: true, symbol: true, quote: true, source: true, type: true } },
    },
  },
};

// Uma ligação sem a chave nem o segredo
/** O que uma ligação com `fromDate` importou só conta desse dia em diante (ligação → dia), esteja onde estiver. */
const fromDateWhere = (fromDates?: Map<string, Date>) => {
  const entries = [...(fromDates ?? new Map<string, Date>()).entries()];
  if (!entries.length) return {};
  return {
    OR: [
      { connectionId: null },
      { connectionId: { notIn: entries.map(([id]) => id) } },
      ...entries.map(([connectionId, from]) => ({ connectionId, date: { gte: from } })),
    ],
  };
};

const CONNECTION_VIEW = {
  omit: { apiKey: true, apiSecret: true },
  include: {
    platform: { select: { id: true, name: true, logo: true } },
    portfolios: {
      select: { id: true, name: true, externalId: true },
      orderBy: { name: 'asc' as const },
    },
  },
};

@Injectable()
export class PrismaPersonalPortfolioRepository implements PersonalPortfolioRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPortfolios(userId: string): Promise<PortfolioWithCount[]> {
    return this.prisma.personalPortfolio.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
      include: {
        // O país da corretora diz o anexo do IRS (J no estrangeiro, G em Portugal)
        platform: { select: { id: true, name: true, logo: true, country: { select: { iso2: true, name: true } } } },
        connection: { select: { fromDate: true } },
        _count: { select: { transactions: true } },
      },
    });
  }

  // Um portefólio como na lista (a plataforma, o `fromDate` da ligação, quantas transações)
  async findPortfolioView(userId: string, portfolioId: string): Promise<PortfolioWithCount | null> {
    return this.prisma.personalPortfolio.findFirst({
      where: { id: portfolioId, userId },
      include: {
        platform: { select: { id: true, name: true, logo: true } },
        connection: { select: { fromDate: true } },
        _count: { select: { transactions: true } },
      },
    });
  }

  /**
   * O que muda quando o resumo da pessoa pode mudar: as transações (quantas e a última
   * mexida), os portefólios e as ligações (nomes, `fromDate`) e a hora de cotações mais
   * recente. Os fechos das ações têm a versão deles, no `StockPriceService`.
   *
   * Dos portefólios e das ligações só conta o que o resumo lê (o nome, a origem, a
   * plataforma e o `fromDate`): o `updatedAt` deles sobe a cada sincronização (`syncedAt`),
   * mesmo sem nada novo, e fazia cair a cache de hora a hora.
   */
  async findSummaryVersion(userId: string): Promise<string> {
    const [transactions, portfolios, hour] = await Promise.all([
      this.prisma.personalPortfolioTransaction.aggregate({
        where: { portfolio: { userId } },
        _count: { _all: true },
        _max: { updatedAt: true },
      }),
      this.prisma.personalPortfolio.findMany({
        where: { userId },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          name: true,
          source: true,
          platformId: true,
          connection: { select: { fromDate: true } },
        },
      }),
      latestRateHour(this.prisma),
    ]);
    return [
      transactions._count._all,
      transactions._max.updatedAt?.getTime() ?? 0,
      portfolios
        .map((p) =>
          [p.id, p.name, p.source, p.platformId ?? '', p.connection?.fromDate?.getTime() ?? ''].join(','),
        )
        .join(';'),
      hour?.getTime() ?? 0,
    ].join(':');
  }

  async findCurrenciesByCodes(shortCodes: string[]): Promise<PortfolioCurrency[]> {
    if (!shortCodes.length) return [];
    return this.prisma.currency.findMany({ where: { shortCode: { in: shortCodes } }, ...CURRENCY });
  }

  async findPortfolio(
    userId: string,
    portfolioId: string,
  ): Promise<PersonalPortfolio | null> {
    return this.prisma.personalPortfolio.findFirst({
      where: { id: portfolioId, userId },
    });
  }

  async findPortfolioByName(
    userId: string,
    name: string,
  ): Promise<PersonalPortfolio | null> {
    return this.prisma.personalPortfolio.findFirst({
      where: { userId, name: { equals: name, mode: 'insensitive' } },
    });
  }

  async createPortfolio(
    userId: string,
    name: string,
  ): Promise<PersonalPortfolio> {
    return this.prisma.personalPortfolio.create({ data: { userId, name } });
  }

  async renamePortfolio(portfolioId: string, name: string): Promise<void> {
    await this.prisma.personalPortfolio.update({ where: { id: portfolioId }, data: { name } });
  }

  // As importadas por uma ligação com `fromDate` (ligação → dia), só desse dia em diante
  async findTransactions(
    portfolioId: string,
    fromDates?: Map<string, Date>,
  ): Promise<PortfolioTransactionWithRefs[]> {
    return this.prisma.personalPortfolioTransaction.findMany({
      where: { portfolioId, ...fromDateWhere(fromDates) },
      orderBy: [{ date: 'desc' }, { externalAt: 'desc' }, { createdAt: 'desc' }],
      omit: NO_REPORT,
      include: TRANSACTION_INCLUDE,
    });
  }

  async createTransaction(
    data: PortfolioTransactionData,
  ): Promise<PortfolioTransactionWithRefs> {
    return this.prisma.personalPortfolioTransaction.create({
      data: {
        ...data,
        valuationReport: (data.valuationReport ?? undefined) as Prisma.InputJsonValue | undefined,
        // A hora das cotações com que se converte (a mais recente guardada)
        rateHour: await latestRateHour(this.prisma),
      },
      omit: NO_REPORT,
      include: TRANSACTION_INCLUDE,
    });
  }

  // Várias de uma vez (uma compra e o dinheiro dela): ou entram todas ou nenhuma
  async createTransactions(rows: PortfolioTransactionData[]): Promise<PortfolioTransactionWithRefs[]> {
    const rateHour = await latestRateHour(this.prisma);
    return this.prisma.$transaction(
      rows.map((data) =>
        this.prisma.personalPortfolioTransaction.create({
          data: { ...data, valuationReport: (data.valuationReport ?? undefined) as Prisma.InputJsonValue | undefined, rateHour },
          omit: NO_REPORT,
          include: TRANSACTION_INCLUDE,
        }),
      ),
    );
  }

  // As transações de um mercado num portefólio que mexem na quantidade (para ver o que se tem)
  async findPositionTransactions(portfolioId: string, instrumentId: string) {
    return this.prisma.personalPortfolioTransaction.findMany({
      where: { portfolioId, instrumentId, kind: { in: ['buy', 'sell', 'adjust'] } },
      select: { kind: true, quantity: true, date: true, externalAt: true, createdAt: true },
    });
  }

  // Todas as transações da pessoa, da mais antiga à mais recente (o resumo soma-as por ordem)
  async findUserTransactions(
    userId: string,
  ): Promise<PortfolioTransactionWithRefs[]> {
    return this.prisma.personalPortfolioTransaction.findMany({
      where: { portfolio: { userId } },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      omit: NO_REPORT,
      include: TRANSACTION_INCLUDE,
    });
  }

  // Os filtros da lista, já com o `fromDate` de cada ligação (o que ela importou, só desse dia)
  private transactionWhere(userId: string, filters: PortfolioTransactionFilters) {
    return {
      portfolio: {
        userId,
        ...(filters.source ? { source: filters.source } : {}),
        ...(filters.platformId ? { platformId: filters.platformId } : {}),
      },
      ...(filters.portfolioId ? { portfolioId: filters.portfolioId } : {}),
      ...(filters.assetId ? { assetId: filters.assetId } : {}),
      ...(filters.kind ? { kind: filters.kind } : {}),
      ...(filters.from || filters.to
        ? {
            date: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
      ...fromDateWhere(filters.fromDates),
    };
  }

  async countTransactionList(userId: string, filters: PortfolioTransactionFilters): Promise<number> {
    return this.prisma.personalPortfolioTransaction.count({ where: this.transactionWhere(userId, filters) });
  }

  // Para somar o dinheiro de todas as da lista: o valor somado na base por moeda, dia e tipo
  // (a conversão é pelo dia, por isso dá o mesmo que linha a linha), com a moeda de cada grupo
  async findTransactionListAmounts(userId: string, filters: PortfolioTransactionFilters) {
    const groups = await this.prisma.personalPortfolioTransaction.groupBy({
      by: ['currencyId', 'date', 'kind'],
      where: this.transactionWhere(userId, filters),
      _sum: { amount: true },
    });
    const currencies = new Map(
      (
        await this.prisma.currency.findMany({
          where: { id: { in: [...new Set(groups.map((group) => group.currencyId))] } },
          ...CURRENCY,
        })
      ).map((currency) => [currency.id, currency]),
    );
    return groups.flatMap((group) => {
      const currency = currencies.get(group.currencyId);
      return currency
        ? [{ kind: group.kind, date: group.date, amount: Number(group._sum.amount ?? 0), currency }]
        : [];
    });
  }

  // As transações da pessoa com os filtros, das mais recentes, com o portefólio de cada
  // uma; com `page`, só essa página
  async findTransactionList(
    userId: string,
    filters: PortfolioTransactionFilters,
    page?: { skip: number; take: number },
  ): Promise<PortfolioTransactionListItem[]> {
    return this.prisma.personalPortfolioTransaction.findMany({
      where: this.transactionWhere(userId, filters),
      ...(page ? { skip: page.skip, take: page.take } : {}),
      orderBy: [{ date: 'desc' }, { externalAt: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
      omit: NO_REPORT,
      include: {
        ...TRANSACTION_INCLUDE,
        portfolio: {
          select: {
            id: true,
            name: true,
            source: true,
            platform: { select: { id: true, name: true, logo: true } },
          },
        },
      },
    });
  }

  // Os ativos que a pessoa tem nalguma transação (para o filtro)
  async findUserAssets(userId: string) {
    return this.prisma.asset.findMany({
      where: { portfolioTransactions: { some: { portfolio: { userId } } } },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, subClass: true, ticker: true },
    });
  }

  async findCurrencyByCode(
    shortCode: string,
  ): Promise<PortfolioCurrency | null> {
    return this.prisma.currency.findUnique({
      where: { shortCode },
      ...CURRENCY,
    });
  }

  async findCurrency(currencyId: string): Promise<PortfolioCurrency | null> {
    return this.prisma.currency.findUnique({
      where: { id: currencyId },
      ...CURRENCY,
    });
  }

  // Um ativo de dinheiro por moeda, no catálogo partilhado; nasce da primeira vez
  // --- bens (as motas): o ativo da pessoa, as transações dele com os relatórios ---

  async createGoodsAsset(data: GoodsAssetData) {
    return this.prisma.asset.create({ data, select: { id: true } });
  }

  async findGoodsAsset(userId: string, assetId: string) {
    return this.prisma.asset.findFirst({
      where: { id: assetId, ownerUserId: userId, details: { not: Prisma.DbNull } },
      select: {
        id: true,
        name: true,
        assetClass: true,
        subClass: true,
        details: true,
        valuationEveryDays: true,
        valuationNextAt: true,
        createdAt: true,
      },
    });
  }

  async updateGoodsAsset(
    assetId: string,
    data: Partial<Pick<GoodsAssetData, 'name' | 'details' | 'valuationEveryDays' | 'valuationNextAt'>>,
  ) {
    return this.prisma.asset.update({ where: { id: assetId }, data, select: { id: true } });
  }

  // As transações de um bem, das mais antigas, com os relatórios
  async findGoodsTransactions(userId: string, assetId: string) {
    return this.prisma.personalPortfolioTransaction.findMany({
      where: { assetId, portfolio: { userId } },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      include: { currency: CURRENCY, portfolio: { select: { id: true, name: true } } },
    });
  }

  // Os bens com a atualização automática vencida, dos mais atrasados
  async findDueGoods(now: Date, take: number) {
    return this.prisma.asset.findMany({
      where: { valuationEveryDays: { not: null }, valuationNextAt: { lte: now }, ownerUserId: { not: null } },
      orderBy: { valuationNextAt: 'asc' },
      take,
      select: { id: true, ownerUserId: true },
    });
  }

  async ensureCashAsset(currency: PortfolioCurrency) {
    return this.prisma.asset.upsert({
      where: { currencyId: currency.id },
      update: {},
      create: {
        assetClass: 'liquidity',
        subClass: 'cash',
        name: currency.name,
        ticker: currency.shortCode,
        currencyId: currency.id,
      },
      select: { id: true },
    });
  }

  async findUserBankAccount(userId: string, bankAccountId: string) {
    return this.prisma.bankAccount.findFirst({
      where: { id: bankAccountId, userId },
      select: { id: true, currencyId: true },
    });
  }

  // Uma corretora de ações ou de cripto pelo nome (a Trading 212 é broker, a Bybit exchange)
  async findBrokerPlatform(name: string) {
    return this.prisma.platform.findFirst({
      where: { type: { in: ['broker', 'exchange'] }, name: { equals: name, mode: 'insensitive' } },
      orderBy: { isActive: 'desc' },
      select: { id: true, name: true },
    });
  }

  async findConnections(userId: string): Promise<BrokerConnectionView[]> {
    return this.prisma.brokerConnection.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      ...CONNECTION_VIEW,
    });
  }

  async findConnectionView(
    userId: string,
    connectionId: string,
  ): Promise<BrokerConnectionView | null> {
    return this.prisma.brokerConnection.findFirst({
      where: { id: connectionId, userId },
      ...CONNECTION_VIEW,
    });
  }

  async findConnection(connectionId: string): Promise<BrokerConnection | null> {
    return this.prisma.brokerConnection.findUnique({ where: { id: connectionId } });
  }

  async findConnectionByAccount(userId: string, platformId: string, externalAccountId: string) {
    return this.prisma.brokerConnection.findUnique({
      where: { userId_platformId_externalAccountId: { userId, platformId, externalAccountId } },
    });
  }

  // As que não estão em pausa e não se sincronizam desde `syncedBefore` (ou nunca)
  async findConnectionsToSync() {
    return this.prisma.brokerConnection.findMany({
      where: { status: { not: 'paused' } },
      orderBy: { syncedAt: { sort: 'asc', nulls: 'first' } },
      select: { id: true, syncedAt: true, syncEveryHours: true },
    });
  }

  async createConnection(data: BrokerConnectionData): Promise<BrokerConnection> {
    return this.prisma.brokerConnection.create({ data });
  }

  async updateConnection(
    connectionId: string,
    data: BrokerConnectionUpdate,
  ): Promise<BrokerConnection> {
    return this.prisma.brokerConnection.update({ where: { id: connectionId }, data });
  }

  // Os portefólios ficam, soltos: soltam-se aqui (e não pelo `SetNull` da base) para o
  // `updatedAt` deles mudar e o resumo em cache se refazer
  async deleteConnection(connectionId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.personalPortfolio.updateMany({ where: { connectionId }, data: { connectionId: null } }),
      this.prisma.brokerConnection.delete({ where: { id: connectionId } }),
      this.prisma.appSetting.deleteMany({ where: { key: skippedSinceKey(connectionId) } }),
    ]);
  }

  // O cursor das ordens e dos dividendos que ficaram de fora (moeda fora do catálogo).
  // Não há coluna para ele na ligação: fica no AppSetting, uma chave por ligação
  async findSkippedSince(connectionId: string): Promise<Date | null> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: skippedSinceKey(connectionId) } });
    const at = row ? new Date(row.value) : null;
    return at && !Number.isNaN(at.getTime()) ? at : null;
  }

  async saveSkippedSince(connectionId: string, at: Date | null): Promise<void> {
    const key = skippedSinceKey(connectionId);
    if (!at) {
      await this.prisma.appSetting.deleteMany({ where: { key } });
      return;
    }
    await this.prisma.appSetting.upsert({
      where: { key },
      update: { value: at.toISOString(), encrypted: false },
      create: { key, value: at.toISOString(), encrypted: false },
    });
  }

  async findConnectionPortfolio(connectionId: string, externalId: string) {
    return this.prisma.personalPortfolio.findFirst({ where: { connectionId, externalId } });
  }

  // Um portefólio de uma ligação que já foi apagada (a mesma conta na mesma corretora)
  async findDetachedApiPortfolio(userId: string, platformId: string, externalId: string) {
    return this.prisma.personalPortfolio.findFirst({
      where: { userId, platformId, externalId, source: 'api', connectionId: null },
    });
  }

  // As importadas que lá estão passam também a ser desta ligação (para não entrarem outra vez)
  async attachPortfolio(portfolioId: string, connectionId: string): Promise<PersonalPortfolio> {
    const [portfolio] = await this.prisma.$transaction([
      this.prisma.personalPortfolio.update({ where: { id: portfolioId }, data: { connectionId } }),
      this.prisma.personalPortfolioTransaction.updateMany({
        where: { portfolioId, externalId: { not: null } },
        data: { connectionId },
      }),
    ]);
    return portfolio;
  }

  // As moedas das transações de um portefólio que não são esta
  async findOtherCurrencies(portfolioId: string, shortCode: string): Promise<PortfolioCurrency[]> {
    // As moedas com alguma transação dele (um EXISTS na base; o `distinct` do Prisma 7
    // traria as transações todas e escolhia em memória)
    return this.prisma.currency.findMany({
      where: { shortCode: { not: shortCode }, portfolioTransactions: { some: { portfolioId } } },
      ...CURRENCY,
    });
  }

  async createApiPortfolio(data: {
    userId: string;
    name: string;
    platformId: string;
    externalId: string;
    connectionId: string;
  }): Promise<PersonalPortfolio> {
    return this.prisma.personalPortfolio.create({ data: { ...data, source: 'api' } });
  }

  // Muda o instante de uma linha importada (o dia, a hora e o valor a essa hora)
  async redateImportedTransaction(id: string, data: { date: Date; externalAt: Date; price: number | null; amount: number }) {
    await this.prisma.personalPortfolioTransaction.update({ where: { id }, data });
  }

  // Uma linha importada da pessoa, para a corrigir à mão (o valor e as notas)
  async findImportedTransaction(userId: string, transactionId: string) {
    return this.prisma.personalPortfolioTransaction.findFirst({
      where: { id: transactionId, connectionId: { not: null }, portfolio: { userId } },
      select: {
        id: true,
        kind: true,
        date: true,
        quantity: true,
        price: true,
        amount: true,
        rateHour: true,
        asset: { select: { subClass: true } },
        currency: CURRENCY,
      },
    });
  }

  // Grava a correção: com o `editedAt` a sincronização já não lhe mexe
  async editImportedTransaction(id: string, data: { amount?: number; price?: number | null; notes?: string | null }) {
    await this.prisma.personalPortfolioTransaction.update({ where: { id }, data: { ...data, editedAt: new Date() } });
  }

  // Um acerto importado que encolhe (o saldo inicial que outro movimento já explica em parte)
  async resizeImportedTransaction(id: string, data: { quantity: number; amount: number }) {
    await this.prisma.personalPortfolioTransaction.update({ where: { id }, data });
  }

  // Um acerto importado que já não faz falta (o movimento que ele cobria já se lê)
  async deleteImportedTransaction(id: string) {
    await this.prisma.personalPortfolioTransaction.delete({ where: { id } });
  }

  // As importadas não levam `rateHour`: são do passado e convertem pela cotação do dia
  // delas. As que já estão (o mesmo `externalId` no portefólio) ficam como estão.
  async createImportedTransactions(rows: ImportedTransactionData[]): Promise<number> {
    if (!rows.length) return 0;
    const result = await this.prisma.personalPortfolioTransaction.createMany({
      data: rows.map((row) => ({ ...row, price: row.price ?? null })),
      skipDuplicates: true,
    });
    return result.count;
  }

  // Os fechos de cada dia destes mercados, do mais antigo. Com `from`, só desse dia em
  // diante e, antes dele, o último de cada mercado (o que vale no primeiro dia)
  async findPriceSeries(instrumentIds: string[], from?: Date): Promise<InstrumentClose[]> {
    if (!instrumentIds.length) return [];
    const [before, rows] = await Promise.all([
      from ? this.findLatestPrices(instrumentIds, from) : Promise.resolve([]),
      this.prisma.instrumentPrice.findMany({
        where: { instrumentId: { in: instrumentIds }, ...(from ? { date: { gte: from } } : {}) },
        orderBy: { date: 'asc' },
        select: { instrumentId: true, date: true, close: true },
      }),
    ]);
    return [
      ...before.sort((a, b) => a.date.getTime() - b.date.getTime()),
      ...rows.map((row) => ({ ...row, close: Number(row.close) })),
    ];
  }

  // O último fecho guardado de cada um destes mercados (com `before`, o último antes desse
  // dia). Escolhido na base (`DISTINCT ON`): o `distinct` do Prisma 7 traz os fechos todos
  // e escolhe em memória
  async findLatestPrices(instrumentIds: string[], before?: Date): Promise<InstrumentClose[]> {
    if (!instrumentIds.length) return [];
    const rows = await this.prisma.$queryRaw<{ instrumentId: string; date: Date; close: Prisma.Decimal }[]>`
      SELECT DISTINCT ON (p."instrumentId") p."instrumentId", p."date", p."close"
        FROM "InstrumentPrice" p
       WHERE p."instrumentId" IN (${Prisma.join(instrumentIds)})
         ${before ? Prisma.sql`AND p."date" < ${before.toISOString().slice(0, 10)}::date` : Prisma.empty}
       ORDER BY p."instrumentId", p."date" DESC`;
    return rows.map((row) => ({ ...row, close: Number(row.close) }));
  }

  // Dos `externalIds`, os que já estão nalgum destes portefólios
  // As que a ligação já importou (estejam no portefólio que estiverem)
  async findKnownExternalIds(connectionId: string, externalIds: string[]) {
    if (!externalIds.length) return new Set<string>();
    const rows = await this.prisma.personalPortfolioTransaction.findMany({
      where: { connectionId, externalId: { in: externalIds } },
      select: { externalId: true },
    });
    return new Set(rows.map((row) => row.externalId!));
  }

  // O ativo do catálogo partilhado com este ISIN (o primeiro, se houver mais)
  async findAssetByIsin(isin: string) {
    return this.prisma.asset.findFirst({
      where: { isin, ownerUserId: null },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
  }

  // Uma moeda cripto do catálogo partilhado pelo ticker (o BTC é um só, de todas as corretoras)
  async findCryptoAsset(ticker: string) {
    return this.prisma.asset.findFirst({
      where: { subClass: 'crypto', ownerUserId: null, ticker: { equals: ticker, mode: 'insensitive' } },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
  }

  // Uma moeda que nenhuma corretora do catálogo tem (entra no catálogo partilhado, como as outras)
  async createCryptoAsset(ticker: string) {
    return this.prisma.asset.create({
      data: { assetClass: 'alternative', subClass: 'crypto', name: ticker, ticker },
      select: { id: true },
    });
  }

  // Os mercados de uma moeda que o portefólio já tem (o mais recente primeiro): o USDC com que se paga
  async findHeldInstruments(portfolioId: string, ticker: string) {
    const rows = await this.prisma.personalPortfolioTransaction.findMany({
      where: {
        portfolioId,
        instrumentId: { not: null },
        kind: { in: ['buy', 'sell', 'adjust'] },
        asset: { ticker: { equals: ticker, mode: 'insensitive' } },
      },
      orderBy: { date: 'desc' },
      distinct: ['instrumentId'],
      select: { instrument: { select: { id: true, assetId: true } } },
    });
    return rows.map((row) => row.instrument!).filter(Boolean);
  }

  // Um mercado do catálogo pela corretora, o tipo e o símbolo
  async findInstrumentBySymbol(source: string, type: string, symbol: string) {
    return this.prisma.instrument.findUnique({
      where: { source_type_symbol: { source, type, symbol } },
      select: { id: true, assetId: true, source: true, type: true, symbol: true, quote: true },
    });
  }

  async createMarketAsset(data: MarketAssetData) {
    return this.prisma.asset.create({
      data: { ...data, assetClass: 'equity' },
      select: { id: true },
    });
  }

  async updateApiPortfolio(portfolioId: string, data: { name: string; externalId: string }) {
    await this.prisma.personalPortfolio.update({ where: { id: portfolioId }, data });
  }

  // Passa as transações de uma moeda de um portefólio para outro. As que o outro já tem (o
  // mesmo `externalId`, importadas de novo depois de uma passagem a meio) saem daqui
  async moveTransactions(fromPortfolioId: string, toPortfolioId: string, currencyId: string) {
    return this.prisma.$transaction(async (tx) => {
      const known = await tx.personalPortfolioTransaction.findMany({
        where: { portfolioId: toPortfolioId, externalId: { not: null } },
        select: { externalId: true },
      });
      const duplicated = known.map((row) => row.externalId!);
      if (duplicated.length)
        await tx.personalPortfolioTransaction.deleteMany({
          where: { portfolioId: fromPortfolioId, currencyId, externalId: { in: duplicated } },
        });
      const result = await tx.personalPortfolioTransaction.updateMany({
        where: { portfolioId: fromPortfolioId, currencyId },
        data: { portfolioId: toPortfolioId },
      });
      return result.count;
    });
  }

  async markPortfolioSynced(portfolioId: string, syncedAt: Date): Promise<void> {
    await this.prisma.personalPortfolio.update({ where: { id: portfolioId }, data: { syncedAt } });
  }
  // Uma transação da pessoa com o portefólio e o ativo (para apagar uma compra, uma venda ou um bem)
  async findOwnTransaction(userId: string, transactionId: string) {
    return this.prisma.personalPortfolioTransaction.findFirst({
      where: { id: transactionId, portfolio: { userId } },
      select: {
        id: true,
        portfolioId: true,
        assetId: true,
        instrumentId: true,
        kind: true,
        date: true,
        amount: true,
        groupId: true,
        externalType: true,
        connectionId: true,
        createdAt: true,
        portfolio: { select: { source: true } },
        asset: { select: { subClass: true } },
      },
    });
  }

  /**
   * As pernas da mesma compra ou venda à mão: as do `groupId` ou, nas de antes dele, as que se gravaram na mesma
   * transação (o mesmo `createdAt`), no mesmo dia e com o mesmo valor, nos portefólios manuais da pessoa.
   */
  async findTradeLegs(
    userId: string,
    leg: { groupId: string | null; createdAt: Date; date: Date; amount: Prisma.Decimal | number },
  ) {
    return this.prisma.personalPortfolioTransaction.findMany({
      where: {
        portfolio: { userId, source: 'manual' },
        connectionId: null,
        savingsPeriodId: null,
        ...(leg.groupId ? { groupId: leg.groupId } : { groupId: null, createdAt: leg.createdAt, date: leg.date, amount: leg.amount }),
      },
      select: { id: true, portfolioId: true, assetId: true, instrumentId: true, kind: true, groupId: true },
    });
  }

  // As linhas da posição de um mercado (ou de um ativo, sem mercado) num portefólio, pela ordem em que aconteceram
  async findPositionRows(portfolioId: string, instrumentId: string | null, assetId: string) {
    return this.prisma.personalPortfolioTransaction.findMany({
      where: { portfolioId, kind: { in: ['buy', 'sell', 'adjust'] }, ...(instrumentId ? { instrumentId } : { assetId, instrumentId: null }) },
      select: { id: true, kind: true, quantity: true },
      orderBy: [{ date: 'asc' }, { externalAt: 'asc' }, { createdAt: 'asc' }],
    });
  }

  // Todas as linhas de um ativo nos portefólios da pessoa (um bem: a entrada, as avaliações, a venda)
  async findAssetRows(userId: string, assetId: string) {
    return this.prisma.personalPortfolioTransaction.findMany({
      where: { assetId, portfolio: { userId } },
      select: { id: true, portfolioId: true, kind: true, date: true, amount: true, groupId: true, createdAt: true, connectionId: true },
    });
  }

  /** As somas por tipo do dinheiro de uma moeda num portefólio até um dia (inclusive), para o saldo nesse dia. */
  async sumCashByKind(portfolioId: string, currencyId: string, upTo: Date) {
    const rows = await this.prisma.personalPortfolioTransaction.groupBy({
      by: ['kind'],
      where: { portfolioId, currencyId, date: { lte: upTo } },
      _sum: { amount: true },
    });
    return rows.map((row) => ({ kind: row.kind, amount: Number(row._sum.amount ?? 0) }));
  }

  /** As duas linhas de uma transferência de dinheiro entre portefólios (o mesmo `groupId`). */
  async findTransferLegs(groupId: string) {
    return this.prisma.personalPortfolioTransaction.findMany({
      where: { groupId, externalType: 'cash_transfer' },
      select: { id: true, portfolioId: true, kind: true },
    });
  }

  async deleteTransactions(ids: string[]) {
    await this.prisma.personalPortfolioTransaction.deleteMany({ where: { id: { in: ids } } });
  }

  // Um bem da pessoa (o `Asset` dela), depois de as linhas saírem
  async deleteOwnAsset(userId: string, assetId: string) {
    await this.prisma.asset.deleteMany({ where: { id: assetId, ownerUserId: userId } });
  }

  async countPortfolioTransactions(portfolioId: string) {
    return this.prisma.personalPortfolioTransaction.count({ where: { portfolioId } });
  }

  async deletePortfolio(portfolioId: string) {
    await this.prisma.personalPortfolio.delete({ where: { id: portfolioId } });
  }
}
