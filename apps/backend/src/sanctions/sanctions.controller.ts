import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtUserAuthGuard } from 'src/auth-user/guards/jwt-user-auth.guard';
import { UserThrottle } from 'src/common/throttle/user-throttle.decorator';
import { SANCTIONS_LIMIT } from 'src/common/throttle/throttle.constants';
import { SanctionsService } from './sanctions.service';

@Controller('sanctions')
@UseGuards(JwtUserAuthGuard)
export class SanctionsController {
  constructor(private readonly sanctionsService: SanctionsService) {}

  // Os regimes de sanções da UE e da ONU por país (EU Sanctions Map)
  @Get()
  @UserThrottle(SANCTIONS_LIMIT)
  findSanctions() {
    return this.sanctionsService.findSanctions();
  }
}
