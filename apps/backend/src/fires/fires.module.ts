import { Module } from '@nestjs/common';
import { FiresController } from './fires.controller';
import { FiresService } from './fires.service';
import { FirmsRepository } from './repositories/firms-repository';

@Module({
  controllers: [FiresController],
  providers: [FiresService, FirmsRepository],
})
export class FiresModule {}
