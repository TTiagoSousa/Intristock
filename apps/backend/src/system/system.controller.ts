import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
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
import { tmpdir } from 'os';
import { pipeline } from 'stream/promises';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { UserAdminGuard } from 'src/auth-user/guards/user-admin.guard';
import { JwtUserPayload } from 'src/auth-user/jwt-payload.interface';
import { SystemService } from './system.service';
import { RequestUpdateDto } from './dto/request-update.dto';
import { CreateBackupDto, RestoreBackupDto } from './dto/backup.dto';
import { BACKUP_NAME_RE, uploadsDir } from './helpers/backupFiles';

type Req = Request & { user: JwtUserPayload };

// Versão instalada, releases, atualizações e backups — só para o administrador.
@Controller('system')
@UseGuards(JwtUserAuthGuard, UserAdminGuard)
export class SystemController {
  constructor(private readonly systemService: SystemService) {}

  @Get('version')
  // lang: pt ou en — a língua das notas (qualquer outro valor dá inglês)
  version(@Query('lang') lang?: string) {
    return this.systemService.version(lang);
  }

  @Get('releases')
  releases(@Query('refresh') refresh?: string, @Query('lang') lang?: string) {
    return this.systemService.releases(refresh === '1', lang);
  }

  @Post('update')
  @HttpCode(202)
  update(@Body() dto: RequestUpdateDto) {
    return this.systemService.update(dto.version);
  }

  @Get('update/status')
  updateStatus() {
    return this.systemService.updateStatus();
  }

  @Get('backups')
  backups() {
    return this.systemService.backups();
  }

  @Get('backups/status')
  backupStatus() {
    return this.systemService.backupStatus();
  }

  @Post('backups')
  @HttpCode(202)
  createBackup(@Req() req: Req, @Body() dto: CreateBackupDto) {
    return this.systemService.createBackup(dto.passphrase, req.user.fullName || req.user.email);
  }

  // Um ficheiro de backup para repor (vai direto para o disco; o nginx deixa-o passar sem limite)
  @Post('backups/upload')
  @UseInterceptors(FileInterceptor('file', { dest: uploadsDir() ?? tmpdir() }))
  uploadBackup(@UploadedFile() file?: { path: string; size: number }) {
    return this.systemService.uploadBackup(file);
  }

  @Post('backups/restore')
  @HttpCode(202)
  restoreBackup(@Req() req: Req, @Body() dto: RestoreBackupDto) {
    return this.systemService.restoreBackup(
      { name: dto.name, upload: dto.upload },
      dto.passphrase,
      req.user.fullName || req.user.email,
    );
  }

  @Get('backups/:name/download')
  async downloadBackup(@Param('name') name: string, @Res() res: Response) {
    if (!BACKUP_NAME_RE.test(name)) throw new NotFoundException('Esse backup não existe.');
    const file = await this.systemService.openBackup(name);
    if (!file) throw new NotFoundException('Esse backup não existe.');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', file.size);
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    await pipeline(file.stream, res).catch(() => undefined);
  }

  @Delete('backups/:name')
  @HttpCode(202)
  deleteBackup(@Req() req: Req, @Param('name') name: string) {
    return this.systemService.deleteBackup(name, req.user.fullName || req.user.email);
  }
}
