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
import { UserThrottle } from 'src/common/throttle/user-throttle.decorator';
import { WORKFLOW_RUN_LIMIT } from 'src/common/throttle/throttle.constants';
import { WorkflowService } from './workflow.service';
import {
  AddWorkflowMemberDto,
  CreateWorkflowDto,
  ImportWorkflowDto,
  RunWorkflowDto,
  SetWorkflowEnabledDto,
  SimulateWorkflowDto,
  TemplateWorkflowDto,
  TestWorkflowNodeDto,
  UpdateWorkflowDto,
  UpdateWorkflowMemberDto,
  WorkflowListQueryDto,
  WorkflowRunsQueryDto,
} from './dto/workflow.dto';

type Authed = Request & { user: JwtUserPayload };

/**
 * Os workflows de uma empresa (módulo `workflows`): a lista, o desenho, ligar e
 * desligar, correr à mão, as execuções, as versões e os membros. Dentro de cada um manda
 * o papel (owner, editor, runner, viewer); o dono e o `workflows.manage` contam como owner.
 */
@Controller('company/:companyId/workflows')
@UseGuards(JwtUserAuthGuard)
export class WorkflowController {
  constructor(private readonly service: WorkflowService) {}

  // Os workflows que vês (filtros: software, projeto, ligado, estado da última execução)
  @Get()
  findAll(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: WorkflowListQueryDto,
  ) {
    return this.service.findAll(req.user.id, companyId, query);
  }

  // Um workflow novo (workflows.create): quem o cria fica owner
  @Post()
  create(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CreateWorkflowDto,
  ) {
    return this.service.create(req.user.id, companyId, dto);
  }

  // Um workflow a partir do JSON de outro (workflows.create): fica desligado
  @Post('import')
  import(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: ImportWorkflowDto,
  ) {
    return this.service.import(req.user.id, companyId, dto);
  }

  // Os tipos de nó (a paleta do editor)
  @Get('nodes')
  nodes(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.service.nodes(req.user.id, companyId);
  }

  // Os repositórios, os projetos com as colunas, o software e as contas
  @Get('options')
  options(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.service.options(req.user.id, companyId);
  }

  // As execuções de todos os workflows em que as podes ver
  // A Agenda: os gatilhos de hora e as execuções à espera, por ordem
  @Get('agenda')
  agenda(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.service.agenda(req.user.id, companyId);
  }

  // Os modelos (workflows prontos a criar)
  @Get('templates')
  templates(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.service.templates(req.user.id, companyId);
  }

  // Um workflow a partir de um modelo (workflows.create): fica desligado
  @Post('templates/:key')
  fromTemplate(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('key') key: string,
    @Body() dto: TemplateWorkflowDto,
  ) {
    return this.service.fromTemplate(req.user.id, companyId, key, dto);
  }

  @Get('runs')
  companyRuns(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: WorkflowRunsQueryDto,
  ) {
    return this.service.companyRuns(req.user.id, companyId, query);
  }

  @Get(':workflowId')
  findOne(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
  ) {
    return this.service.findOne(req.user.id, companyId, workflowId);
  }

  // Guarda (editor): o desenho e as definições guardam uma versão
  @Patch(':workflowId')
  update(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Body() dto: UpdateWorkflowDto,
  ) {
    return this.service.update(req.user.id, companyId, workflowId, dto);
  }

  // Liga ou desliga (editor)
  @Post(':workflowId/enabled')
  setEnabled(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Body() dto: SetWorkflowEnabledDto,
  ) {
    return this.service.setEnabled(
      req.user.id,
      companyId,
      workflowId,
      dto.enabled,
    );
  }

  // Apaga (owner)
  @Delete(':workflowId')
  remove(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
  ) {
    return this.service.remove(req.user.id, companyId, workflowId);
  }

  // «Correr agora» (runner e workflows.run), com dados opcionais
  @Post(':workflowId/run')
  @UserThrottle(WORKFLOW_RUN_LIMIT)
  run(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Body() dto: RunWorkflowDto,
  ) {
    return this.service.run(req.user.id, companyId, workflowId, dto.data);
  }

  // Simula o desenho do editor sem gravar nada (editor)
  @Post(':workflowId/simulate')
  @UserThrottle(WORKFLOW_RUN_LIMIT)
  simulate(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Body() dto: SimulateWorkflowDto,
  ) {
    return this.service.simulate(req.user.id, companyId, workflowId, dto);
  }

  // «Testar passo»: corre só esse passo (os que escrevem, por omissão, só mostram o que fariam)
  @Post(':workflowId/test-node')
  @UserThrottle(WORKFLOW_RUN_LIMIT)
  testNode(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Body() dto: TestWorkflowNodeDto,
  ) {
    return this.service.testNode(req.user.id, companyId, workflowId, dto);
  }

  // O que cada passo deu da última vez (os dados de exemplo do editor)
  @Get(':workflowId/samples')
  samples(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
  ) {
    return this.service.samples(req.user.id, companyId, workflowId);
  }

  @Get(':workflowId/runs')
  runs(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Query() query: WorkflowRunsQueryDto,
  ) {
    return this.service.runs(req.user.id, companyId, workflowId, query);
  }

  @Get(':workflowId/runs/:runId')
  findRun(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return this.service.findRun(req.user.id, companyId, workflowId, runId);
  }

  @Post(':workflowId/runs/:runId/retry')
  @UserThrottle(WORKFLOW_RUN_LIMIT)
  retry(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return this.service.retry(
      req.user.id,
      companyId,
      workflowId,
      runId,
      'retry',
    );
  }

  // Corre outra vez desde o gatilho, com os mesmos dados
  @Post(':workflowId/runs/:runId/rerun')
  @UserThrottle(WORKFLOW_RUN_LIMIT)
  rerun(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return this.service.retry(
      req.user.id,
      companyId,
      workflowId,
      runId,
      'rerun',
    );
  }

  // «Retomar agora»: a que está parada num «Esperar» continua já
  @Post(':workflowId/runs/:runId/resume')
  resume(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return this.service.resume(req.user.id, companyId, workflowId, runId);
  }

  @Post(':workflowId/runs/:runId/cancel')
  cancel(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return this.service.cancel(req.user.id, companyId, workflowId, runId);
  }

  @Get(':workflowId/versions')
  versions(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
  ) {
    return this.service.versions(req.user.id, companyId, workflowId);
  }

  // Volta a uma versão (editor): fica guardada como uma versão nova
  @Post(':workflowId/versions/:versionId/restore')
  restore(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ) {
    return this.service.restore(req.user.id, companyId, workflowId, versionId);
  }

  // Os membros (owner)
  @Post(':workflowId/members')
  addMember(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Body() dto: AddWorkflowMemberDto,
  ) {
    return this.service.addMember(req.user.id, companyId, workflowId, dto);
  }

  @Patch(':workflowId/members/:memberId')
  updateMember(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateWorkflowMemberDto,
  ) {
    return this.service.updateMember(
      req.user.id,
      companyId,
      workflowId,
      memberId,
      dto,
    );
  }

  @Delete(':workflowId/members/:memberId')
  removeMember(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('workflowId', ParseUUIDPipe) workflowId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.service.removeMember(
      req.user.id,
      companyId,
      workflowId,
      memberId,
    );
  }
}
