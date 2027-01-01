import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AppSettingModule } from 'src/app-setting/app-setting.module';
import { CompanyModule } from 'src/company/company.module';
import { GoogleController, GoogleOAuthController } from './google.controller';
import { GoogleService } from './google.service';
import { PrismaGoogleRepository } from './repositories/prisma/prisma-google-repository';

@Module({
  // O JWT só assina o `state` do consentimento (com um segredo próprio, googleStateSecret)
  imports: [AppSettingModule, CompanyModule, JwtModule.register({})],
  controllers: [GoogleOAuthController, GoogleController],
  providers: [GoogleService, PrismaGoogleRepository],
  // Os passos do Gmail, do Drive e do Tasks dos workflows usam o serviço
  exports: [GoogleService],
})
export class GoogleModule {}
