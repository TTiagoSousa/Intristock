import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { JwtUserPayload } from 'src/auth-user/jwt-payload.interface';
import { CompanyBudgetService } from './company-budget.service';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';

type AuthRequest = Request & { user: JwtUserPayload };

@Controller('company/:companyId/budgets')
@UseGuards(JwtUserAuthGuard)
export class CompanyBudgetController {
  constructor(private readonly service: CompanyBudgetService) {}

  @Get()
  findAll(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.service.findAll(req.user.id, companyId);
  }

  @Post()
  create(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CreateBudgetDto,
  ) {
    return this.service.create(req.user.id, companyId, dto);
  }

  @Patch(':budgetId')
  update(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('budgetId', ParseUUIDPipe) budgetId: string,
    @Body() dto: UpdateBudgetDto,
  ) {
    return this.service.update(req.user.id, companyId, budgetId, dto);
  }

  @Delete(':budgetId')
  remove(
    @Req() req: AuthRequest,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('budgetId', ParseUUIDPipe) budgetId: string,
  ) {
    return this.service.remove(req.user.id, companyId, budgetId);
  }
}
