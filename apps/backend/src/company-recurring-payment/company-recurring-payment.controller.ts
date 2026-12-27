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
import { UpcomingPaymentsQueryDto } from 'src/company-member/dto/upcoming-payments-query.dto';
import { CompanyRecurringPaymentService } from './company-recurring-payment.service';
import { CreateRecurringPaymentDto } from './dto/create-recurring-payment.dto';
import { UpdateRecurringPaymentDto } from './dto/update-recurring-payment.dto';

type AuthRequest = Request & { user: JwtUserPayload };

@Controller('company/:companyId/recurring-payments')
@UseGuards(JwtUserAuthGuard)
export class CompanyRecurringPaymentController {
  constructor(private readonly service: CompanyRecurringPaymentService) {}

  @Get()
  findAll(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.service.findAll(req.user.id, companyId);
  }

  // Os períodos por registar (os próximos pagamentos), antes de `:recurringId`
  @Get('upcoming')
  upcoming(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: UpcomingPaymentsQueryDto,
  ) {
    return this.service.upcoming(req.user.id, companyId, query.months);
  }

  @Post()
  create(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CreateRecurringPaymentDto,
  ) {
    return this.service.create(req.user.id, companyId, dto);
  }

  @Patch(':recurringId')
  update(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('recurringId', ParseUUIDPipe) recurringId: string,
    @Body() dto: UpdateRecurringPaymentDto,
  ) {
    return this.service.update(req.user.id, companyId, recurringId, dto);
  }

  @Delete(':recurringId')
  remove(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('recurringId', ParseUUIDPipe) recurringId: string,
  ) {
    return this.service.remove(req.user.id, companyId, recurringId);
  }
}
