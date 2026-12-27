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
import { resolvePagination } from 'src/common/pagination';
import { CompanyProductionService } from './company-production.service';
import {
  CreateProductionDto,
  FindProductionsQueryDto,
  UpdateProductionDto,
} from './dto/production.dto';

// A produção da empresa: gasta itens do stock e horas de máquina e faz uma peça,
// que entra no stock ao custo do que gastou
@Controller('company/:companyId/productions')
@UseGuards(JwtUserAuthGuard)
export class CompanyProductionController {
  constructor(private readonly productionService: CompanyProductionService) {}

  @Get()
  findAll(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: FindProductionsQueryDto,
  ) {
    return this.productionService.findAll(
      req.user.id,
      companyId,
      resolvePagination(query),
      {
        status: query.status,
        itemId: query.itemId,
      },
    );
  }

  // Os itens de stock e as máquinas que o formulário escolhe
  @Get('options')
  findOptions(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.productionService.findOptions(req.user.id, companyId);
  }

  @Get(':productionId')
  findOne(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('productionId', ParseUUIDPipe) productionId: string,
  ) {
    return this.productionService.findOne(req.user.id, companyId, productionId);
  }

  @Post()
  create(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CreateProductionDto,
  ) {
    return this.productionService.create(req.user.id, companyId, dto);
  }

  @Patch(':productionId')
  update(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('productionId', ParseUUIDPipe) productionId: string,
    @Body() dto: UpdateProductionDto,
  ) {
    return this.productionService.update(
      req.user.id,
      companyId,
      productionId,
      dto,
    );
  }

  @Post(':productionId/complete')
  complete(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('productionId', ParseUUIDPipe) productionId: string,
  ) {
    return this.productionService.complete(
      req.user.id,
      companyId,
      productionId,
    );
  }

  @Post(':productionId/cancel')
  cancel(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('productionId', ParseUUIDPipe) productionId: string,
  ) {
    return this.productionService.cancel(req.user.id, companyId, productionId);
  }

  @Delete(':productionId')
  delete(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('productionId', ParseUUIDPipe) productionId: string,
  ) {
    return this.productionService.delete(req.user.id, companyId, productionId);
  }
}
