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
import { PaginationQueryDto, resolvePagination } from 'src/common/pagination';
import { CompanyAssetUsageService } from './company-asset-usage.service';
import {
  CreateAssetUsageDto,
  UpdateAssetUsageDto,
} from './dto/asset-usage.dto';

// Um ativo: a ficha com o uso da máquina, o mapa de amortizações e as horas à mão
@Controller('company/:companyId/assets/:assetId')
@UseGuards(JwtUserAuthGuard)
export class CompanyAssetUsageController {
  constructor(private readonly usageService: CompanyAssetUsageService) {}

  @Get()
  findOne(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.usageService.findOne(req.user.id, companyId, assetId);
  }

  @Get('schedule')
  findSchedule(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.usageService.findSchedule(req.user.id, companyId, assetId);
  }

  @Get('usage')
  findUsage(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.usageService.findUsage(
      req.user.id,
      companyId,
      assetId,
      resolvePagination(query),
    );
  }

  @Post('usage')
  createUsage(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Body() dto: CreateAssetUsageDto,
  ) {
    return this.usageService.createUsage(req.user.id, companyId, assetId, dto);
  }

  @Patch('usage/:usageId')
  updateUsage(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Param('usageId', ParseUUIDPipe) usageId: string,
    @Body() dto: UpdateAssetUsageDto,
  ) {
    return this.usageService.updateUsage(
      req.user.id,
      companyId,
      assetId,
      usageId,
      dto,
    );
  }

  @Delete('usage/:usageId')
  deleteUsage(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Param('usageId', ParseUUIDPipe) usageId: string,
  ) {
    return this.usageService.deleteUsage(
      req.user.id,
      companyId,
      assetId,
      usageId,
    );
  }
}
