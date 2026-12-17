import { Module } from '@nestjs/common';
import { AppSettingModule } from 'src/app-setting/app-setting.module';
import { CyberThreatsController } from './cyber-threats.controller';
import { CyberThreatsService } from './cyber-threats.service';
import { ThreatFeedsRepository } from './repositories/threat-feeds-repository';
import { IpGeoRepository } from './repositories/ip-geo-repository';

@Module({
  imports: [AppSettingModule],
  controllers: [CyberThreatsController],
  providers: [CyberThreatsService, ThreatFeedsRepository, IpGeoRepository],
})
export class CyberThreatsModule {}
