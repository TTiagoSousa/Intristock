import { Module } from '@nestjs/common';
import { WorldEventsController } from './world-events.controller';
import { WorldEventsService } from './world-events.service';
import { GdeltRepository } from './repositories/gdelt-repository';

@Module({
  controllers: [WorldEventsController],
  providers: [WorldEventsService, GdeltRepository],
})
export class WorldEventsModule {}
