import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { UserThrottle } from 'src/common/throttle/user-throttle.decorator';
import { FIRES_LIMIT } from 'src/common/throttle/throttle.constants';
import { FiresService } from './fires.service';

@Controller('fires')
@UseGuards(JwtUserAuthGuard)
export class FiresController {
  constructor(private readonly firesService: FiresService) {}

  // Os focos de incêndio das últimas 24 h (NASA FIRMS)
  @Get()
  @UserThrottle(FIRES_LIMIT)
  findFires() {
    return this.firesService.findFires();
  }
}
