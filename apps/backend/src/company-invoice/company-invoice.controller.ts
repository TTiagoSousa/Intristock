import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { JwtUserPayload } from 'src/auth-user/jwt-payload.interface';
import { CompanyInvoiceService } from './company-invoice.service';
import { CreateCompanyInvoiceDto } from './dto/create-company-invoice.dto';
import { UpdateCompanyInvoiceDto } from './dto/update-company-invoice.dto';
import { FindCompanyInvoicesQueryDto } from './dto/find-company-invoices-query.dto';
import { AllocateInvoiceDto } from './dto/allocate-invoice.dto';

type AuthRequest = Request & { user: JwtUserPayload };

@Controller('company/:companyId/invoices')
@UseGuards(JwtUserAuthGuard)
export class CompanyInvoiceController {
  constructor(private readonly invoiceService: CompanyInvoiceService) {}

  @Get()
  findAll(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: FindCompanyInvoicesQueryDto,
  ) {
    return this.invoiceService.findAll(req.user.id, companyId, query);
  }

  // A antiguidade do que está por pagar e por receber (antes de `:invoiceId`)
  @Get('summary')
  summary(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.invoiceService.summary(req.user.id, companyId);
  }

  // As faturas que um pagamento liquida
  @Get('by-payment/:paymentId')
  forPayment(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
  ) {
    return this.invoiceService.forPayment(req.user.id, companyId, paymentId);
  }

  @Get(':invoiceId')
  findOne(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ) {
    return this.invoiceService.findOne(req.user.id, companyId, invoiceId);
  }

  @Post()
  create(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CreateCompanyInvoiceDto,
  ) {
    return this.invoiceService.create(req.user.id, companyId, dto);
  }

  @Patch(':invoiceId')
  update(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Body() dto: UpdateCompanyInvoiceDto,
  ) {
    return this.invoiceService.update(req.user.id, companyId, invoiceId, dto);
  }

  @Post(':invoiceId/cancel')
  cancel(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ) {
    return this.invoiceService.cancel(req.user.id, companyId, invoiceId);
  }

  @Delete(':invoiceId')
  remove(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ) {
    return this.invoiceService.remove(req.user.id, companyId, invoiceId);
  }

  @Post(':invoiceId/allocations')
  allocate(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Body() dto: AllocateInvoiceDto,
  ) {
    return this.invoiceService.allocate(req.user.id, companyId, dto.paymentId, [
      { invoiceId, amount: dto.amount },
    ]);
  }

  @Delete(':invoiceId/allocations/:allocationId')
  unallocate(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Param('allocationId', ParseUUIDPipe) allocationId: string,
  ) {
    return this.invoiceService.unallocate(
      req.user.id,
      companyId,
      invoiceId,
      allocationId,
    );
  }
}
