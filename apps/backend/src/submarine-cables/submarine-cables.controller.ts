import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { UserThrottle } from 'src/common/throttle/user-throttle.decorator';
import { SUBMARINE_CABLES_LIMIT } from 'src/common/throttle/throttle.constants';
import { SubmarineCablesService } from './submarine-cables.service';

@Controller('submarine-cables')
@UseGuards(JwtUserAuthGuard)
export class SubmarineCablesController {
  constructor(
    private readonly submarineCablesService: SubmarineCablesService,
  ) {}

  // Os cabos submarinos de internet (TeleGeography): os traçados e os pontos de chegada
  @Get()
  @UserThrottle(SUBMARINE_CABLES_LIMIT)
  findCables() {
    return this.submarineCablesService.findCables();
  }

  // A ficha de um cabo: comprimento, donos, ano e onde chega a terra
  @Get(':id')
  @UserThrottle(SUBMARINE_CABLES_LIMIT)
  findCable(@Param('id') id: string) {
    return this.submarineCablesService.findCable(id);
  }
}
