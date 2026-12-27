import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { JwtUserPayload } from 'src/auth-user/jwt-payload.interface';
import { CompanyGroupService } from './company-group.service';
import { SetCompanyParentDto } from './dto/set-company-parent.dto';
import { CompanyGroupQueryDto } from './dto/company-group-query.dto';

@Controller('company/:companyId')
@UseGuards(JwtUserAuthGuard)
export class CompanyGroupController {
  constructor(private readonly groupService: CompanyGroupService) {}

  // A empresa-mãe (só o dono, e a mãe também tem de ser dele); `null` tira-a do grupo
  @Patch('parent')
  setParent(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: SetCompanyParentDto,
  ) {
    return this.groupService.setParent(req.user.id, companyId, dto.parentId);
  }

  // As contas do grupo na moeda da mãe, sem os pagamentos entre as empresas dele
  @Get('group')
  summary(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: CompanyGroupQueryDto,
  ) {
    return this.groupService.summary(req.user.id, companyId, query);
  }
}
