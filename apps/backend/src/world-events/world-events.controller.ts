import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { UserThrottle } from 'src/common/throttle/user-throttle.decorator';
import { WORLD_EVENTS_LIMIT } from 'src/common/throttle/throttle.constants';
import { WorldEventsService } from './world-events.service';

@Controller('world-events')
@UseGuards(JwtUserAuthGuard)
export class WorldEventsController {
  constructor(private readonly worldEventsService: WorldEventsService) {}

  // Os acontecimentos do mundo (GDELT) das últimas 24 h, com onde aconteceram (as janelas de 1, 6 e 24 h juntas)
  @Get()
  @UserThrottle(WORLD_EVENTS_LIMIT)
  findEvents() {
    return this.worldEventsService.findEvents();
  }
}
