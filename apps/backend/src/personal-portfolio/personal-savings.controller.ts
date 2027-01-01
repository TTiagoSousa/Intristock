import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { JwtUserPayload } from 'src/auth-user/jwt-payload.interface';
import { PersonalSavingsService } from './personal-savings.service';
import { ConfirmSavingsPeriodDto, SavingsPlanDto, SavingsPlanQueryDto } from './dto/personal-savings.dto';

type AuthRequest = Request & { user: JwtUserPayload };

/** As regras de conta poupança de um portefólio manual (registado antes do dos portefólios: `savings/...`). */
@Controller('personal-portfolio/savings')
@UseGuards(JwtUserAuthGuard)
export class PersonalSavingsController {
  constructor(private readonly savings: PersonalSavingsService) {}

  // As regras, o resumo de hoje, os períodos (calculado vs gravado) e os próximos; sem conta, `plan` nulo
  @Get(':portfolioId')
  find(@Req() req: AuthRequest, @Param('portfolioId', ParseUUIDPipe) portfolioId: string) {
    return this.savings.find(req.user.id, portfolioId);
  }

  // Cria ou substitui as regras; com `dryRun=true` só diz o que mudava nos períodos já gravados
  @Put(':portfolioId')
  save(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Body() dto: SavingsPlanDto,
    @Query() query: SavingsPlanQueryDto,
  ) {
    return this.savings.save(req.user.id, portfolioId, dto, query.dryRun === 'true');
  }

  // Tira as regras (as transações gravadas ficam)
  @Delete(':portfolioId')
  remove(@Req() req: AuthRequest, @Param('portfolioId', ParseUUIDPipe) portfolioId: string) {
    return this.savings.remove(req.user.id, portfolioId);
  }

  // Um período corrigido ou apagado volta ao que o motor calcula
  @Post(':portfolioId/periods/:periodId/reset')
  resetPeriod(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Param('periodId', ParseUUIDPipe) periodId: string,
  ) {
    return this.savings.resetPeriod(req.user.id, portfolioId, periodId);
  }

  // O que se recebeu num pagamento de juros (o proposto, ou corrigir um confirmado)
  @Post(':portfolioId/periods/:periodId/confirm')
  confirmPeriod(
    @Req() req: AuthRequest,
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Param('periodId', ParseUUIDPipe) periodId: string,
    @Body() dto: ConfirmSavingsPeriodDto,
  ) {
    return this.savings.confirmPeriod(req.user.id, portfolioId, periodId, dto);
  }

  // Põe em dia agora
  @Post(':portfolioId/sync')
  sync(@Req() req: AuthRequest, @Param('portfolioId', ParseUUIDPipe) portfolioId: string) {
    return this.savings.syncNow(req.user.id, portfolioId);
  }
}
