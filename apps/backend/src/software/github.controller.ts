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
import { GithubService } from './github.service';
import { UserThrottle } from 'src/common/throttle/user-throttle.decorator';
import { GITHUB_CHECK_LIMIT } from 'src/common/throttle/throttle.constants';
import {
  CheckGithubTokenDto,
  CreateGithubConnectionDto,
  KeepGithubRepositoryDto,
  UpdateGithubConnectionDto,
  UpdateGithubIssueDto,
  UpdateGithubRepositoryDto,
} from './dto/github.dto';

type Req = Request & { user: JwtUserPayload };

/** As ligações da empresa ao GitHub e os repositórios delas (módulo `software`). */
@Controller('company/:companyId/github')
@UseGuards(JwtUserAuthGuard)
export class GithubController {
  constructor(private readonly service: GithubService) {}

  @Get('connections')
  connections(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.service.connections(req.user.id, companyId);
  }

  // O primeiro passo: o token → a conta e os repositórios que vê (nada se grava nem se escreve)
  @Post('connections/check')
  @UserThrottle(GITHUB_CHECK_LIMIT)
  check(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CheckGithubTokenDto,
  ) {
    return this.service.check(req.user.id, companyId, dto);
  }

  @Post('connections')
  connect(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CreateGithubConnectionDto,
  ) {
    return this.service.connect(req.user.id, companyId, dto);
  }

  @Patch('connections/:id')
  updateConnection(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGithubConnectionDto,
  ) {
    return this.service.updateConnection(req.user.id, companyId, id, dto);
  }

  @Delete('connections/:id')
  deleteConnection(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deleteConnection(req.user.id, companyId, id);
  }

  // Volta a ler o repositório da chave e se ela pode escrever nas issues
  @Post('connections/:id/refresh')
  refreshConnection(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.refreshConnection(req.user.id, companyId, id);
  }

  // Uma chave de antes com vários repositórios: o que fica com ela
  @Post('connections/:id/keep')
  keepRepository(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: KeepGithubRepositoryDto,
  ) {
    return this.service.keepRepository(
      req.user.id,
      companyId,
      id,
      dto.repositoryId,
    );
  }

  @Patch('repositories/:id')
  updateRepository(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGithubRepositoryDto,
  ) {
    return this.service.updateRepository(req.user.id, companyId, id, dto);
  }

  // O estado de uma issue no IntriStock (fecha ou reabre no GitHub quando a chave pode)
  @Patch('issues/:id')
  updateIssue(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGithubIssueDto,
  ) {
    return this.service.updateIssueStatus(
      req.user.id,
      companyId,
      id,
      dto.status,
    );
  }
}
