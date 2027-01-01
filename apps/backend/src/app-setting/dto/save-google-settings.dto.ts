import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class SaveGoogleSettingsDto {
  // O Client ID de uma app OAuth do Google (termina em .apps.googleusercontent.com)
  @IsString()
  @MaxLength(200)
  @Matches(/\.apps\.googleusercontent\.com$/, {
    message: 'O Client ID do Google termina em .apps.googleusercontent.com',
  })
  clientId: string;

  // Em branco mantém o segredo que já estava guardado
  @IsOptional()
  @IsString()
  @MaxLength(200)
  clientSecret?: string;
}
