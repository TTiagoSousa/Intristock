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
import { CompanyAuditService } from './company-audit.service';
import { FindCompanyAuditQueryDto } from './dto/find-company-audit-query.dto';

@Controller('company/:companyId/audit')
@UseGuards(JwtUserAuthGuard)
export class CompanyAuditController {
  constructor(private readonly auditService: CompanyAuditService) {}

  // O registo de alterações (permissão `audit.view`; o histórico de um pagamento ou de um
  // fornecedor também com a de ver essa área)
  @Get()
  findAll(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: FindCompanyAuditQueryDto,
  ) {
    return this.auditService.findAll(req.user.id, companyId, query);
  }

  @Get('export.csv')
  async exportCsv(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: FindCompanyAuditQueryDto,
    @Res() res: Response,
  ) {
    const body = await this.auditService.exportCsv(
      req.user.id,
      companyId,
      query,
    );
    sendCsv(res, 'registo-de-alteracoes', body);
  }
}
