import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { UserThrottle } from 'src/common/throttle/user-throttle.decorator';
import { CYBER_THREATS_LIMIT } from 'src/common/throttle/throttle.constants';
import { CyberThreatsService } from './cyber-threats.service';

@Controller('cyber-threats')
@UseGuards(JwtUserAuthGuard)
export class CyberThreatsController {
  constructor(private readonly cyberThreatsService: CyberThreatsService) {}

  // As ameaças informáticas no mapa: servidores de comando, malware, IPs que atacam e indicadores do OTX
  @Get()
  @UserThrottle(CYBER_THREATS_LIMIT)
  findThreats() {
    return this.cyberThreatsService.findThreats();
  }
}
