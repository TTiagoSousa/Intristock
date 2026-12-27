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
import { CompanyProjectService } from './company-project.service';
import {
  CommentDto,
  CreateTaskDto,
  LinkDto,
  RelationDto,
  TaskFilterDto,
  UpdateTaskDto,
} from './dto/company-project.dto';

type Authed = Request & { user: JwtUserPayload };

/** As tarefas de um projeto: a lista com filtros, o detalhe, os comentários, os links e as relações. */
@Controller('company/:companyId/projects')
@UseGuards(JwtUserAuthGuard)
export class ProjectTaskController {
  constructor(private readonly service: CompanyProjectService) {}

  // As tarefas, com os filtros
  @Get(':projectId/tasks')
  findTasks(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: TaskFilterDto,
  ) {
    return this.service.findTasks(req.user.id, companyId, projectId, query);
  }

  // Uma tarefa nova (member)
  @Post(':projectId/tasks')
  createTask(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateTaskDto,
  ) {
    return this.service.createTask(req.user.id, companyId, projectId, dto);
  }

  // Uma tarefa com tudo
  @Get(':projectId/tasks/:taskId')
  findTask(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.service.findTask(req.user.id, companyId, projectId, taskId);
  }

  // Muda ou arrasta uma tarefa (member)
  @Patch(':projectId/tasks/:taskId')
  updateTask(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.service.updateTask(
      req.user.id,
      companyId,
      projectId,
      taskId,
      dto,
    );
  }

  // Apaga uma tarefa (member)
  @Delete(':projectId/tasks/:taskId')
  removeTask(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.service.removeTask(req.user.id, companyId, projectId, taskId);
  }

  // Um comentário (member)
  @Post(':projectId/tasks/:taskId/comments')
  addComment(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: CommentDto,
  ) {
    return this.service.addComment(
      req.user.id,
      companyId,
      projectId,
      taskId,
      dto.body,
    );
  }

  // Muda o teu comentário
  @Patch(':projectId/tasks/:taskId/comments/:commentId')
  updateComment(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body() dto: CommentDto,
  ) {
    return this.service.updateComment(
      req.user.id,
      companyId,
      projectId,
      taskId,
      commentId,
      dto.body,
    );
  }

  // Apaga um comentário (o teu, ou admin)
  @Delete(':projectId/tasks/:taskId/comments/:commentId')
  removeComment(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
  ) {
    return this.service.removeComment(
      req.user.id,
      companyId,
      projectId,
      taskId,
      commentId,
    );
  }

  // Um link (member)
  @Post(':projectId/tasks/:taskId/links')
  addLink(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: LinkDto,
  ) {
    return this.service.addLink(req.user.id, companyId, projectId, taskId, dto);
  }

  // Tira um link (member)
  @Delete(':projectId/tasks/:taskId/links/:linkId')
  removeLink(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('linkId', ParseUUIDPipe) linkId: string,
  ) {
    return this.service.removeLink(
      req.user.id,
      companyId,
      projectId,
      taskId,
      linkId,
    );
  }

  // Liga a outra tarefa (member)
  @Post(':projectId/tasks/:taskId/relations')
  addRelation(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: RelationDto,
  ) {
    return this.service.addRelation(
      req.user.id,
      companyId,
      projectId,
      taskId,
      dto,
    );
  }

  // Desfaz uma relação (member)
  @Delete(':projectId/tasks/:taskId/relations/:relationId')
  removeRelation(
    @Req() req: Authed,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('relationId', ParseUUIDPipe) relationId: string,
  ) {
    return this.service.removeRelation(
      req.user.id,
      companyId,
      projectId,
      taskId,
      relationId,
    );
  }
}
