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
import { SoftwareService } from './software.service';
import { GithubService } from './github.service';
import {
  CreateSoftwareDto,
  SoftwareDetailQueryDto,
  SoftwarePaymentsQueryDto,
  UpdateSoftwareDto,
} from './dto/software.dto';
import { SoftwareIssuesQueryDto } from './dto/github.dto';
import { UserThrottle } from 'src/common/throttle/user-throttle.decorator';
import { GITHUB_SYNC_LIMIT } from 'src/common/throttle/throttle.constants';
import {
  CreateSoftwareComponentDto,
  ReorderSoftwareComponentsDto,
  UpdateSoftwareComponentDto,
} from './dto/software-component.dto';

type Req = Request & { user: JwtUserPayload };

/** O software de uma empresa (módulo `software`). */
@Controller('company/:companyId/software')
@UseGuards(JwtUserAuthGuard)
export class SoftwareController {
  constructor(
    private readonly service: SoftwareService,
    private readonly github: GithubService,
  ) {}

  @Get()
  findAll(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.service.findAll(req.user.id, companyId);
  }

  @Post()
  create(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CreateSoftwareDto,
  ) {
    return this.service.create(req.user.id, companyId, dto);
  }

  // Pelo id ou pelo slug (o do endereço da página)
  @Get(':software')
  findOne(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('software') software: string,
    @Query() query: SoftwareDetailQueryDto,
  ) {
    return this.service.findOne(req.user.id, companyId, software, query.months);
  }

  // Os pagamentos do software, às páginas (10); as contas vêm com a página (somadas na base)
  @Get(':software/payments')
  payments(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('software') software: string,
    @Query() query: SoftwarePaymentsQueryDto,
  ) {
    return this.service.findPayments(
      req.user.id,
      companyId,
      software,
      query.page,
    );
  }

  @Patch(':software')
  update(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('software') software: string,
    @Body() dto: UpdateSoftwareDto,
  ) {
    return this.service.update(req.user.id, companyId, software, dto);
  }

  @Delete(':software')
  delete(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('software') software: string,
  ) {
    return this.service.delete(req.user.id, companyId, software);
  }

  // As partes do software (o site, as apps, o servidor…)
  @Post(':software/components')
  createComponent(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('software') software: string,
    @Body() dto: CreateSoftwareComponentDto,
  ) {
    return this.service.createComponent(req.user.id, companyId, software, dto);
  }

  @Post(':software/components/reorder')
  reorderComponents(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('software') software: string,
    @Body() dto: ReorderSoftwareComponentsDto,
  ) {
    return this.service.reorderComponents(
      req.user.id,
      companyId,
      software,
      dto.ids,
    );
  }

  @Patch(':software/components/:componentId')
  updateComponent(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('software') software: string,
    @Param('componentId', ParseUUIDPipe) componentId: string,
    @Body() dto: UpdateSoftwareComponentDto,
  ) {
    return this.service.updateComponent(
      req.user.id,
      companyId,
      software,
      componentId,
      dto,
    );
  }

  @Delete(':software/components/:componentId')
  deleteComponent(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('software') software: string,
    @Param('componentId', ParseUUIDPipe) componentId: string,
  ) {
    return this.service.deleteComponent(
      req.user.id,
      companyId,
      software,
      componentId,
    );
  }

  // As issues e os PRs dos repositórios do software (os guardados; abrir não vai ao GitHub),
  // com os filtros na base e às páginas por coluna
  @Get(':software/issues')
  issues(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('software') software: string,
    @Query() query: SoftwareIssuesQueryDto,
  ) {
    return this.github.softwareIssues(req.user.id, companyId, software, query);
  }

  // O «Atualizar»: lê já as issues no GitHub (uma leitura a correr não começa outra: espera-se por ela)
  @Post(':software/issues/sync')
  @UserThrottle(GITHUB_SYNC_LIMIT)
  syncIssues(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('software') software: string,
  ) {
    return this.github.syncSoftwareIssues(req.user.id, companyId, software);
  }
}
