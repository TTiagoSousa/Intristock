import { Module } from '@nestjs/common';
import { MilitaryBasesController } from './military-bases.controller';
import { MilitaryBasesService } from './military-bases.service';
import { WikidataRepository } from './repositories/wikidata-repository';

@Module({
  controllers: [MilitaryBasesController],
  providers: [MilitaryBasesService, WikidataRepository],
})
export class MilitaryBasesModule {}
