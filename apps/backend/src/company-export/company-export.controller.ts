import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { JwtUserPayload } from 'src/auth-user/jwt-payload.interface';
import { sendCsv } from 'src/common/csv/toCsv';
import { StockBalanceQueryDto } from 'src/company-stock/dto/stock-balance-query.dto';
import { CompanyExportService } from './company-export.service';
import {
  ExportEntriesQueryDto,
  ExportPaymentsQueryDto,
} from './dto/export-entries-query.dto';

type Req = Request & { user: JwtUserPayload };

/**
 * As exportações em CSV das listas da empresa (`…/export.csv`), com os filtros de cada lista e a
 * permissão de a ver. O módulo regista-se antes dos das listas no `app.module`: o `GET :slug` dos
 * fornecedores apanhava o `export.csv`.
 */
@Controller('company/:companyId')
@UseGuards(JwtUserAuthGuard)
export class CompanyExportController {
  constructor(private readonly service: CompanyExportService) {}

  @Get('payments/export.csv')
  async payments(
    @Req() req: Req,
    @Res() res: Response,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: ExportPaymentsQueryDto,
  ) {
    sendCsv(
      res,
      `pagamentos-${today()}`,
      await this.service.payments(req.user.id, companyId, query),
    );
  }

  @Get('stock/balance/export.csv')
  async stockBalance(
    @Req() req: Req,
    @Res() res: Response,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: StockBalanceQueryDto,
  ) {
    sendCsv(
      res,
      `stock-${query.asOf ?? today()}`,
      await this.service.stockBalance(req.user.id, companyId, query.asOf),
    );
  }

  @Get('stock/movements/export.csv')
  async stockMovements(
    @Req() req: Req,
    @Res() res: Response,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query('itemId', new ParseUUIDPipe({ optional: true })) itemId?: string,
  ) {
    sendCsv(
      res,
      `movimentos-stock-${today()}`,
      await this.service.stockMovements(req.user.id, companyId, itemId),
    );
  }

  @Get('assets/export.csv')
  async assets(
    @Req() req: Req,
    @Res() res: Response,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    sendCsv(
      res,
      `ativos-${today()}`,
      await this.service.assets(req.user.id, companyId),
    );
  }

  @Get('suppliers/export.csv')
  async suppliers(
    @Req() req: Req,
    @Res() res: Response,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    sendCsv(
      res,
      `fornecedores-${today()}`,
      await this.service.suppliers(req.user.id, companyId),
    );
  }

  @Get('time-tracking/entries/export.csv')
  async timeEntries(
    @Req() req: Req,
    @Res() res: Response,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: ExportEntriesQueryDto,
  ) {
    sendCsv(
      res,
      `horas-${query.from}-${query.to}`,
      await this.service.timeEntries(req.user.id, companyId, query),
    );
  }
}

const today = () => new Date().toISOString().slice(0, 10);
