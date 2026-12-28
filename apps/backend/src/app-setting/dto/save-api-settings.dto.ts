import { Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUrl, ValidateNested } from 'class-validator';
import {
  ABUSECH_PROVIDERS,
  ANTHROPIC_PROVIDERS,
  CLOUDFLARE_PROVIDERS,
  COUNTRY_PROVIDERS,
  CURRENCY_PROVIDERS,
  EXCHANGE_PROVIDERS,
  OTX_PROVIDERS,
  PROPFIRM_PROVIDERS,
} from '../helpers/apiProviders';

const URL_OPTIONS = { protocols: ['https', 'http'], require_protocol: true, require_tld: false };

class CurrencyApiSettingDto {
  @IsIn(CURRENCY_PROVIDERS.map((p) => p.id))
  provider: string;

  @IsUrl(URL_OPTIONS)
  url: string;

  // Em branco mantém a chave que já estava guardada
  @IsOptional()
  @IsString()
  key?: string;
}

class CountryApiSettingDto {
  @IsIn(COUNTRY_PROVIDERS.map((p) => p.id))
  provider: string;

  @IsUrl(URL_OPTIONS)
  url: string;

  @IsOptional()
  @IsString()
  key?: string;
}

class PropfirmApiSettingDto {
  @IsIn(PROPFIRM_PROVIDERS.map((p) => p.id))
  provider: string;

  @IsUrl(URL_OPTIONS)
  url: string;

  @IsOptional()
  @IsString()
  key?: string;
}

class ExchangeApiSettingDto {
  @IsIn(EXCHANGE_PROVIDERS.map((p) => p.id))
  provider: string;

  @IsUrl(URL_OPTIONS)
  url: string;

  // Opcional mesmo sem nenhuma guardada: a API funciona sem chave
  @IsOptional()
  @IsString()
  key?: string;
}

class AbusechApiSettingDto {
  @IsIn(ABUSECH_PROVIDERS.map((p) => p.id))
  provider: string;

  @IsUrl(URL_OPTIONS)
  url: string;

  @IsOptional()
  @IsString()
  key?: string;
}

class OtxApiSettingDto {
  @IsIn(OTX_PROVIDERS.map((p) => p.id))
  provider: string;

  @IsUrl(URL_OPTIONS)
  url: string;

  @IsOptional()
  @IsString()
  key?: string;
}

class AnthropicApiSettingDto {
  @IsIn(ANTHROPIC_PROVIDERS.map((p) => p.id))
  provider: string;

  @IsUrl(URL_OPTIONS)
  url: string;

  @IsOptional()
  @IsString()
  key?: string;
}

class CloudflareApiSettingDto {
  @IsIn(CLOUDFLARE_PROVIDERS.map((p) => p.id))
  provider: string;

  @IsUrl(URL_OPTIONS)
  url: string;

  @IsOptional()
  @IsString()
  key?: string;
}

export class SaveApiSettingsDto {
  @ValidateNested()
  @Type(() => CurrencyApiSettingDto)
  currency: CurrencyApiSettingDto;

  @ValidateNested()
  @Type(() => CountryApiSettingDto)
  country: CountryApiSettingDto;

  // Opcional: o assistente da instalação não a manda
  @IsOptional()
  @ValidateNested()
  @Type(() => PropfirmApiSettingDto)
  propfirm?: PropfirmApiSettingDto;

  // Opcional: a chave das exchanges não é obrigatória
  @IsOptional()
  @ValidateNested()
  @Type(() => ExchangeApiSettingDto)
  exchange?: ExchangeApiSettingDto;

  // As ameaças informáticas do mapa: só vêm quando se grava o cartão delas
  @IsOptional()
  @ValidateNested()
  @Type(() => AbusechApiSettingDto)
  abusech?: AbusechApiSettingDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => OtxApiSettingDto)
  otx?: OtxApiSettingDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => CloudflareApiSettingDto)
  cloudflare?: CloudflareApiSettingDto;

  // A IA dos workflows: só vem quando se grava o cartão dela
  @IsOptional()
  @ValidateNested()
  @Type(() => AnthropicApiSettingDto)
  anthropic?: AnthropicApiSettingDto;
}
