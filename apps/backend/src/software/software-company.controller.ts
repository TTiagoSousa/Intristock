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
import { SoftwareOverviewQueryDto } from './dto/software.dto';
import {
  CreateSoftwareLabelDto,
  UpdateSoftwareLabelDto,
} from './dto/software-label.dto';

type Req = Request & { user: JwtUserPayload };

/**
 * O que é de todo o software da empresa: o painel, as etiquetas e quem pode ser responsável.
 * Fora de `/software` para não chocar com o `:software` (o slug de cada um).
 */
@Controller('company/:companyId')
@UseGuards(JwtUserAuthGuard)
export class SoftwareCompanyController {
  constructor(private readonly service: SoftwareService) {}

  @Get('software-overview')
  overview(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: SoftwareOverviewQueryDto,
  ) {
    return this.service.overview(req.user.id, companyId, query.months);
  }

  @Get('software-people')
  people(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.service.people(req.user.id, companyId);
  }

  @Get('software-labels')
  findLabels(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.service.findLabels(req.user.id, companyId);
  }

  @Post('software-labels')
  createLabel(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CreateSoftwareLabelDto,
  ) {
    return this.service.createLabel(req.user.id, companyId, dto);
  }

  @Patch('software-labels/:labelId')
  updateLabel(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('labelId', ParseUUIDPipe) labelId: string,
    @Body() dto: UpdateSoftwareLabelDto,
  ) {
    return this.service.updateLabel(req.user.id, companyId, labelId, dto);
  }

  @Delete('software-labels/:labelId')
  deleteLabel(
    @Req() req: Req,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('labelId', ParseUUIDPipe) labelId: string,
  ) {
    return this.service.deleteLabel(req.user.id, companyId, labelId);
  }
}
