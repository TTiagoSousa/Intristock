import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { JwtUserPayload } from 'src/auth-user/jwt-payload.interface';
import { PersonalPortfolioService } from './personal-portfolio.service';
import {
  ConnectBrokerDto,
  CreateCashTransactionDto,
  CreateCashTransferDto,
  CreatePortfolioDto,
  CreatePositionTransactionDto,
  MarketPriceQueryDto,
  MarketSearchQueryDto,
  PortfolioAllocationQueryDto,
  PortfolioPositionsQueryDto,
  PortfolioSummaryQueryDto,
  PortfolioTransactionsQueryDto,
  MoveImportedTransactionDto,
  SaveBrokerAllocationDto,
  UpdateBrokerConnectionDto,
  UpdatePortfolioDto,
  UpdateImportedTransactionDto,
} from './dto/personal-portfolio.dto';
import { UpdateCashTransactionDto } from './dto/personal-savings.dto';

type AuthRequest = Request & { user: JwtUserPayload };

@Controller('personal-portfolio')
@UseGuards(JwtUserAuthGuard)
export class PersonalPortfolioController {
  constructor(private readonly portfolioService: PersonalPortfolioService) {}

  @Get()
  findPortfolios(@Req() req: AuthRequest) {
    return this.portfolioService.findPortfolios(req.user.id);
  }

  // O valor de cada portefólio ao longo do tempo, na moeda pedida
  @Get('summary')
  summarize(@Req() req: AuthRequest, @Query() query: PortfolioSummaryQueryDto) {
    return this.portfolioService.summarize(req.user.id, query.currencyId, query.range);
  }

  // O que se tem hoje, por categoria geral (dinheiro, títulos, cripto…) e por ativo, na moeda pedida
  @Get('allocation')
  allocation(@Req() req: AuthRequest, @Query() query: PortfolioAllocationQueryDto) {
    return this.portfolioService.allocation(req.user.id, query.currencyId);
  }

  // Quanto o total cresceu desde o início, este ano e no último mês (a TWR e o ganho em dinheiro)
  @Get('growth')
  growth(@Req() req: AuthRequest, @Query() query: PortfolioAllocationQueryDto) {
    return this.portfolioService.growth(req.user.id, query.currencyId);
  }

  // Tudo o que se tem, de todos os portefólios (ou de um): as posições com a variação do dia e o dinheiro
  @Get('positions')
  allPositions(@Req() req: AuthRequest, @Query() query: PortfolioPositionsQueryDto) {
    return this.portfolioService.allPositions(req.user.id, query);
  }

  // Os dividendos e os juros: por mês, de onde vêm, quanto rendem ao ano e a estimativa dos próximos 12 meses
  @Get('income')
  income(@Req() req: AuthRequest, @Query() query: PortfolioAllocationQueryDto) {
    return this.portfolioService.income(req.user.id, query.currencyId);
  }

  // A rentabilidade de cada mês e ano, as quedas e a exposição de hoje
  @Get('analysis')
  analysis(@Req() req: AuthRequest, @Query() query: PortfolioAllocationQueryDto) {
    return this.portfolioService.analysis(req.user.id, query.currencyId);
  }

  // Um ativo: o mercado do gráfico, quanto se tem em cada portefólio, os dividendos e as compras e vendas
  @Get('assets/:assetId')
  asset(
    @Req() req: AuthRequest,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Query() query: PortfolioAllocationQueryDto,
  ) {
    return this.portfolioService.asset(req.user.id, assetId, query.currencyId);
  }

  // Os mercados para uma compra à mão: ações e ETF no Yahoo, pares de cripto na Binance ou na Coinbase
  @Get('markets/search')
  searchMarkets(@Query() query: MarketSearchQueryDto) {
    return this.portfolioService.searchMarkets(query);
  }

  // O fecho de um mercado num dia (o preço que o formulário propõe)
  @Get('markets/price')
  marketPrice(@Query() query: MarketPriceQueryDto) {
    return this.portfolioService.marketPrice(query);
  }

  // Todas as transações da pessoa, com os filtros
  @Get('transactions')
  findAllTransactions(@Req() req: AuthRequest, @Query() query: PortfolioTransactionsQueryDto) {
    return this.portfolioService.findAllTransactions(req.user.id, query);
  }

  // As ligações às corretoras (Trading 212): sincronizadas no intervalo de cada uma (1 h, 1 dia, 7 dias)
  @Get('connections')
  findConnections(@Req() req: AuthRequest) {
    return this.portfolioService.findConnections(req.user.id);
  }

  @Post('connections')
  connectBroker(@Req() req: AuthRequest, @Body() dto: ConnectBrokerDto) {
    return this.portfolioService.connectBroker(req.user.id, dto);
  }

  @Patch('connections/:connectionId')
  updateConnection(
    @Req() req: AuthRequest,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
    @Body() dto: UpdateBrokerConnectionDto,
  ) {
    return this.portfolioService.updateConnection(req.user.id, connectionId, dto);
  }

  @Post('connections/:connectionId/sync')
  syncConnection(
    @Req() req: AuthRequest,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
  ) {
    return this.portfolioService.syncConnection(req.user.id, connectionId);
  }

  @Delete('connections/:connectionId')
  deleteConnection(
    @Req() req: AuthRequest,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
  ) {
    return this.portfolioService.deleteConnection(req.user.id, connectionId);
  }

  // Para que portefólio vai cada ativo e o dinheiro de cada moeda de uma ligação (sem escolha, o da corretora)
  @Get('connections/:connectionId/allocations')
  findBrokerAllocations(@Req() req: AuthRequest, @Param('connectionId', ParseUUIDPipe) connectionId: string) {
    return this.portfolioService.findBrokerAllocations(req.user.id, connectionId);
  }

  @Put('connections/:connectionId/allocations')
  saveBrokerAllocation(
    @Req() req: AuthRequest,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
    @Body() dto: SaveBrokerAllocationDto,
  ) {
    return this.portfolioService.saveBrokerAllocation(req.user.id, connectionId, dto);
  }

  // Uma linha importada vai para outro portefólio (escolhida à mão) ou volta às escolhas (nulo)
  @Patch('connections/:connectionId/transactions/:transactionId')
  moveImportedTransaction(
    @Req() req: AuthRequest,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() dto: MoveImportedTransactionDto,
  ) {
    return this.portfolioService.moveImportedTransaction(req.user.id, connectionId, transactionId, dto);
  }

  @Post()
  createPortfolio(@Req() req: AuthRequest, @Body() dto: CreatePortfolioDto) {
    return this.portfolioService.createPortfolio(req.user.id, dto.name);
  }

  // Corrigir uma linha que veio da corretora (o valor e as notas); a sincronização deixa de lhe mexer
  @Patch('imported-transactions/:transactionId')
  updateImportedTransaction(
    @Req() req: AuthRequest,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() dto: UpdateImportedTransactionDto,
  ) {
    return this.portfolioService.updateImportedTransaction(req.user.id, transactionId, dto);
  }

  // Muda o nome de um portefólio manual
  @Patch(':portfolioId')
  updatePortfolio(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Body() dto: UpdatePortfolioDto,
  ) {
    return this.portfolioService.updatePortfolio(req.user.id, portfolioId, dto.name);
  }

  // Um portefólio (a plataforma, a ligação, quantas transações)
  @Delete(':portfolioId')
  deletePortfolio(@Req() req: AuthRequest, @Param('portfolioId', ParseUUIDPipe) portfolioId: string) {
    return this.portfolioService.deletePortfolio(req.user.id, portfolioId);
  }

  @Get(':portfolioId')
  findPortfolio(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
  ) {
    return this.portfolioService.findPortfolio(req.user.id, portfolioId);
  }

  // As ações do portefólio: quantidade, custo médio, último fecho e valor
  @Get(':portfolioId/positions')
  findPositions(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    // A moeda em que vêm também o custo, o preço e o valor (`display`)
    @Query('currencyId', new ParseUUIDPipe({ optional: true })) currencyId?: string,
  ) {
    return this.portfolioService.findPositions(req.user.id, portfolioId, currencyId);
  }

  @Get(':portfolioId/transactions')
  findTransactions(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
  ) {
    return this.portfolioService.findTransactions(req.user.id, portfolioId);
  }

  // Uma compra ou venda à mão (ações do Yahoo, cripto da Binance ou da Coinbase) e o dinheiro dela
  @Post(':portfolioId/transactions/position')
  createPositionTransaction(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Body() dto: CreatePositionTransactionDto,
  ) {
    return this.portfolioService.createPositionTransaction(req.user.id, portfolioId, dto);
  }

  // Dinheiro passivo (uma conta poupança): depósito, levantamento, juros, comissão, imposto
  @Post(':portfolioId/transactions/cash')
  createCashTransaction(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Body() dto: CreateCashTransactionDto,
  ) {
    return this.portfolioService.createCashTransaction(
      req.user.id,
      portfolioId,
      dto,
    );
  }

  // Dinheiro de um portefólio manual para outro (um valor ou tudo), na mesma moeda
  @Post(':portfolioId/transactions/transfer')
  createCashTransfer(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Body() dto: CreateCashTransferDto,
  ) {
    return this.portfolioService.createCashTransfer(req.user.id, portfolioId, dto);
  }

  // Corrigir uma transação de dinheiro de um portefólio manual (as da conta poupança também)
  @Patch(':portfolioId/transactions/:transactionId')
  updateCashTransaction(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) _portfolioId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() dto: UpdateCashTransactionDto,
  ) {
    return this.portfolioService.updateCashTransaction(req.user.id, transactionId, dto);
  }

  @Delete(':portfolioId/transactions/:transactionId')
  deleteCashTransaction(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) _portfolioId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ) {
    return this.portfolioService.deleteCashTransaction(req.user.id, transactionId);
  }
}
