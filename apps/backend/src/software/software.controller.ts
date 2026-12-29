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
import {
  CreateSoftwareDto,
  SoftwareDetailQueryDto,
  SoftwarePaymentsQueryDto,
  UpdateSoftwareDto,
} from './dto/software.dto';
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
  constructor(private readonly service: SoftwareService) {}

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
}
