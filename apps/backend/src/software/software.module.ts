import { Module } from '@nestjs/common';
import { CompanyModule } from 'src/company/company.module';
import { SoftwareController } from './software.controller';
import { SoftwareCompanyController } from './software-company.controller';
import { SoftwareService } from './software.service';
import { PrismaSoftwareRepository } from './repositories/prisma/prisma-software-repository';

@Module({
  imports: [CompanyModule],
  controllers: [SoftwareController, SoftwareCompanyController],
  providers: [
    SoftwareService,
    { provide: PrismaSoftwareRepository, useClass: PrismaSoftwareRepository },
  ],
})
export class SoftwareModule {}
