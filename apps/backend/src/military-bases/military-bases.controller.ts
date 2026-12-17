import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { UserThrottle } from 'src/common/throttle/user-throttle.decorator';
import { MILITARY_BASES_LIMIT } from 'src/common/throttle/throttle.constants';
import { MilitaryBasesService } from './military-bases.service';

@Controller('military-bases')
@UseGuards(JwtUserAuthGuard)
export class MilitaryBasesController {
  constructor(private readonly militaryBasesService: MilitaryBasesService) {}

  // As bases militares do mundo (Wikidata), com o tipo, o país e quem as opera
  @Get()
  @UserThrottle(MILITARY_BASES_LIMIT)
  findBases() {
    return this.militaryBasesService.findBases();
  }
}
