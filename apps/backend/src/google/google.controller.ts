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
import { GoogleService } from './google.service';
import { GoogleKind } from './googleKinds';
import {
  ConnectGoogleDto,
  GoogleCallbackDto,
  GoogleConnectionsQueryDto,
  UpdateGoogleConnectionDto,
} from './dto/google.dto';
import {
  CreateEmailRuleDto,
  ReorderEmailRulesDto,
  RunEmailRulesDto,
  UpdateEmailRuleDto,
} from './dto/email-rule.dto';

type Req = Request & { user: JwtUserPayload };

/** O regresso do consentimento do Google (a página `/Google/callback` passa o código). */
@Controller('google')
@UseGuards(JwtUserAuthGuard)
export class GoogleOAuthController {
  constructor(private readonly service: GoogleService) {}

  @Post('oauth/callback')
  callback(@Req() req: Req, @Body() dto: GoogleCallbackDto) {
    return this.service.callback(req.user.id, dto);
  }
}

/** As contas Google de uma empresa (Apps ligadas) e as regras do Gmail. */
@Controller('company/:companyId/google')
@UseGuards(JwtUserAuthGuard)
export class GoogleController {
  constructor(private readonly service: GoogleService) {}

  @Get('connections')
  connections(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: GoogleConnectionsQueryDto,
  ) {
    return this.service.connections(req.user.id, companyId, query.kind);
  }

  // O endereço do consentimento do Google para ligar uma conta
  @Post('connections/connect')
  connect(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: ConnectGoogleDto,
  ) {
    return this.service.connect(req.user.id, companyId, dto.kind as GoogleKind);
  }

  @Get('connections/:id')
  connection(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.connection(req.user.id, companyId, id);
  }

  @Patch('connections/:id')
  updateConnection(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGoogleConnectionDto,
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

  @Get('connections/:id/rules')
  rules(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.rules(req.user.id, companyId, id);
  }

  @Post('connections/:id/rules')
  createRule(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateEmailRuleDto,
  ) {
    return this.service.createRule(req.user.id, companyId, id, dto);
  }

  // O «Testar»: quantos emails dos últimos 90 dias apanharia (não muda nada)
  @Post('connections/:id/rules/preview')
  previewRule(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateEmailRuleDto,
  ) {
    return this.service.previewRule(req.user.id, companyId, id, dto);
  }

  @Post('connections/:id/rules/run')
  runRules(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RunEmailRulesDto,
  ) {
    return this.service.runRules(req.user.id, companyId, id, dto.scope);
  }

  @Put('connections/:id/rules/order')
  reorderRules(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReorderEmailRulesDto,
  ) {
    return this.service.reorderRules(req.user.id, companyId, id, dto.ids);
  }

  @Patch('connections/:id/rules/:ruleId')
  updateRule(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('ruleId', ParseUUIDPipe) ruleId: string,
    @Body() dto: UpdateEmailRuleDto,
  ) {
    return this.service.updateRule(req.user.id, companyId, id, ruleId, dto);
  }

  @Delete('connections/:id/rules/:ruleId')
  deleteRule(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('ruleId', ParseUUIDPipe) ruleId: string,
  ) {
    return this.service.deleteRule(req.user.id, companyId, id, ruleId);
  }
}
