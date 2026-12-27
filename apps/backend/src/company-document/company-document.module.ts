import { Module } from '@nestjs/common';
import { CompanyModule } from 'src/company/company.module';
import { StorageModule } from 'src/storage/storage.module';
import { CompanyDocumentController } from './company-document.controller';
import { CompanyDocumentService } from './company-document.service';
import { PrismaCompanyDocumentRepository } from './repositories/prisma/prisma-company-document-repository';

@Module({
  imports: [CompanyModule, StorageModule],
  controllers: [CompanyDocumentController],
  providers: [CompanyDocumentService, PrismaCompanyDocumentRepository],
  exports: [CompanyDocumentService],
})
export class CompanyDocumentModule {}
