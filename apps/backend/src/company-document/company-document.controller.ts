import { pipeline } from 'stream/promises';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { JwtUserPayload } from 'src/auth-user/jwt-payload.interface';
import { MAX_FILE_SIZE } from 'src/company-payment-document/helpers/assertFileIsAllowed';
import { UploadedFile as UploadedFileShape } from 'src/company-payment-document/company-payment-document.service';
import { CompanyDocumentService } from './company-document.service';
import { CompanyDocumentTargetDto } from './dto/company-document.dto';

// Os documentos soltos da empresa: os da empresa, de um fornecedor, de um ativo, de um item ou de uma fatura
@Controller('company/:companyId/documents')
@UseGuards(JwtUserAuthGuard)
export class CompanyDocumentController {
  constructor(private readonly documentService: CompanyDocumentService) {}

  @Get()
  findAll(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query() query: CompanyDocumentTargetDto,
  ) {
    return this.documentService.findAll(
      req.user.id,
      companyId,
      query.entityType,
      query.entityId,
    );
  }

  @Post()
  // Em memória: o buffer é preciso inteiro para se confirmar o tipo pelos bytes
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_FILE_SIZE } }),
  )
  upload(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() body: CompanyDocumentTargetDto,
    @UploadedFile() file: UploadedFileShape | undefined,
  ) {
    if (!file) {
      throw new BadRequestException('Não veio nenhum ficheiro');
    }
    return this.documentService.upload(
      req.user.id,
      companyId,
      body.entityType,
      body.entityId,
      file,
    );
  }

  @Get(':documentId/download')
  async download(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Res() res: Response,
  ) {
    const { document, stream } = await this.documentService.download(
      req.user.id,
      companyId,
      documentId,
    );

    res.setHeader('Content-Type', document.mimeType);
    res.setHeader('Content-Length', document.size);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(document.fileName)}`,
    );
    res.setHeader('Cache-Control', 'private, no-store');

    await pipeline(stream, res).catch(() => undefined);
  }

  @Delete(':documentId')
  remove(
    @Req() req: Request & { user: JwtUserPayload },
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ) {
    return this.documentService.remove(req.user.id, companyId, documentId);
  }
}
