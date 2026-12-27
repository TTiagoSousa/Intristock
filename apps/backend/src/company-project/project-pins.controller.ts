import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { JwtUserPayload } from 'src/auth-user/jwt-payload.interface';
import { CompanyProjectService } from './company-project.service';

/** Os projetos fixados de quem pede, de todas as empresas (o `/Dashboard`). */
@Controller('projects')
@UseGuards(JwtUserAuthGuard)
export class ProjectPinsController {
  constructor(private readonly service: CompanyProjectService) {}

  @Get('pinned')
  pinned(@Req() req: Request & { user: JwtUserPayload }) {
    return this.service.pinned(req.user.id);
  }
}
