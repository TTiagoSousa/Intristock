import { Module } from '@nestjs/common';
import { SubmarineCablesController } from './submarine-cables.controller';
import { SubmarineCablesService } from './submarine-cables.service';
import { TeleGeographyRepository } from './repositories/telegeography-repository';

@Module({
  controllers: [SubmarineCablesController],
  providers: [SubmarineCablesService, TeleGeographyRepository],
})
export class SubmarineCablesModule {}
