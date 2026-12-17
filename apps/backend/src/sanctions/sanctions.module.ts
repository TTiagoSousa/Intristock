import { Module } from '@nestjs/common';
import { SanctionsController } from './sanctions.controller';
import { SanctionsService } from './sanctions.service';
import { EuSanctionsRepository } from './repositories/eu-sanctions-repository';

@Module({
  controllers: [SanctionsController],
  providers: [SanctionsService, EuSanctionsRepository],
})
export class SanctionsModule {}
