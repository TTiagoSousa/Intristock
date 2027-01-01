import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { GOOGLE_KINDS } from '../googleKinds';

export class ConnectGoogleDto {
  @IsIn(GOOGLE_KINDS)
  kind: string;
}

export class GoogleConnectionsQueryDto {
  @IsOptional()
  @IsIn(GOOGLE_KINDS)
  kind?: string;
}

/** O que a página `/Google/callback` recebe do Google e passa ao backend. */
export class GoogleCallbackDto {
  @IsString()
  @MaxLength(4000)
  state: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  code?: string;

  // `access_denied` quando a pessoa carrega em «Cancelar» no Google
  @IsOptional()
  @IsString()
  @MaxLength(200)
  error?: string;
}

export class UpdateGoogleConnectionDto {
  // Pausada: as regras e os passos não a usam (a ligação fica)
  @IsIn(['active', 'paused'])
  status: string;
}
