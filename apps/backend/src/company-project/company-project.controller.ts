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
import { CompanyProjectService } from './company-project.service';
import {
  AddProjectMemberDto,
  CreateCycleDto,
  CreateModuleDto,
  CreateProjectDto,
  CreateStateDto,
  DeleteStateQueryDto,
  ReorderStatesDto,
  UpdateCycleDto,
  UpdateModuleDto,
  UpdateProjectDto,
  UpdateProjectMemberDto,
  UpdateStateDto,
} from './dto/company-project.dto';

type Authed = Request & { user: JwtUserPayload };

/**
 * Os projetos de uma empresa (módulo `projects`): a lista, as definições, os membros,
 * as colunas, os módulos, os ciclos e o fixar. Dentro de um projeto manda o papel
 * (`admin`, `member`, `viewer`); o dono da empresa conta como admin.
 */
@Controller('company/:companyId/projects')
@UseGuards(JwtUserAuthGuard)
export class CompanyProjectController {
  constructor(private readonly service: CompanyProjectService) {}

  // Os projetos da empresa que vês
  @Get()
  findAll(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.service.findAll(req.user.id, companyId);
  }

  // Um projeto novo (projects.create): quem o cria fica admin
  @Post()
  create(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CreateProjectDto,
  ) {
    return this.service.create(req.user.id, companyId, dto);
  }

  // Um projeto: colunas, módulos, ciclos, membros e o teu papel
  @Get(':projectId')
  findOne(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.service.findOne(req.user.id, companyId, projectId);
  }

  // As contas que podem entrar e o software da empresa (admin)
  @Get(':projectId/options')
  options(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.service.options(req.user.id, companyId, projectId);
  }

  // As definições gerais, as etiquetas e o arquivo (admin)
  @Patch(':projectId')
  update(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.service.update(req.user.id, companyId, projectId, dto);
  }

  // Apaga o projeto com tudo (admin)
  @Delete(':projectId')
  remove(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.service.remove(req.user.id, companyId, projectId);
  }

  // Fixa o projeto no /Dashboard
  @Post(':projectId/pin')
  pin(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.service.pin(req.user.id, companyId, projectId);
  }

  // Tira o projeto dos fixados
  @Delete(':projectId/pin')
  unpin(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.service.unpin(req.user.id, projectId);
  }

  // Põe alguém no projeto (admin)
  @Post(':projectId/members')
  addMember(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: AddProjectMemberDto,
  ) {
    return this.service.addMember(req.user.id, companyId, projectId, dto);
  }

  // Muda o papel de alguém (admin)
  @Patch(':projectId/members/:memberId')
  updateMember(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateProjectMemberDto,
  ) {
    return this.service.updateMember(
      req.user.id,
      companyId,
      projectId,
      memberId,
      dto,
    );
  }

  // Tira alguém do projeto (admin)
  @Delete(':projectId/members/:memberId')
  removeMember(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.service.removeMember(
      req.user.id,
      companyId,
      projectId,
      memberId,
    );
  }

  // Uma coluna nova (admin)
  @Post(':projectId/states')
  createState(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateStateDto,
  ) {
    return this.service.createState(req.user.id, companyId, projectId, dto);
  }

  // A ordem das colunas (admin)
  @Put(':projectId/states/order')
  reorderStates(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ReorderStatesDto,
  ) {
    return this.service.reorderStates(
      req.user.id,
      companyId,
      projectId,
      dto.ids,
    );
  }

  // Muda uma coluna (admin)
  @Patch(':projectId/states/:stateId')
  updateState(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('stateId', ParseUUIDPipe) stateId: string,
    @Body() dto: UpdateStateDto,
  ) {
    return this.service.updateState(
      req.user.id,
      companyId,
      projectId,
      stateId,
      dto,
    );
  }

  // Tira uma coluna; as tarefas vão para ?moveTo (admin)
  @Delete(':projectId/states/:stateId')
  removeState(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('stateId', ParseUUIDPipe) stateId: string,
    @Query() query: DeleteStateQueryDto,
  ) {
    return this.service.removeState(
      req.user.id,
      companyId,
      projectId,
      stateId,
      query.moveTo,
    );
  }

  // Um módulo novo (admin)
  @Post(':projectId/modules')
  createModule(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateModuleDto,
  ) {
    return this.service.createModule(req.user.id, companyId, projectId, dto);
  }

  // Muda um módulo (admin)
  @Patch(':projectId/modules/:moduleId')
  updateModule(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('moduleId', ParseUUIDPipe) moduleId: string,
    @Body() dto: UpdateModuleDto,
  ) {
    return this.service.updateModule(
      req.user.id,
      companyId,
      projectId,
      moduleId,
      dto,
    );
  }

  // Tira um módulo (admin)
  @Delete(':projectId/modules/:moduleId')
  removeModule(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('moduleId', ParseUUIDPipe) moduleId: string,
  ) {
    return this.service.removeModule(
      req.user.id,
      companyId,
      projectId,
      moduleId,
    );
  }

  // Um ciclo novo (admin)
  @Post(':projectId/cycles')
  createCycle(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateCycleDto,
  ) {
    return this.service.createCycle(req.user.id, companyId, projectId, dto);
  }

  // Muda um ciclo (admin)
  @Patch(':projectId/cycles/:cycleId')
  updateCycle(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
    @Body() dto: UpdateCycleDto,
  ) {
    return this.service.updateCycle(
      req.user.id,
      companyId,
      projectId,
      cycleId,
      dto,
    );
  }

  // Tira um ciclo (admin)
  @Delete(':projectId/cycles/:cycleId')
  removeCycle(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
  ) {
    return this.service.removeCycle(req.user.id, companyId, projectId, cycleId);
  }
}
