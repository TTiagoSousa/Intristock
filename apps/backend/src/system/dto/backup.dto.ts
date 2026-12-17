import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateBackupDto {
  // A frase com que o ficheiro se cifra: sem ela não se abre (nem aqui)
  @IsString()
  @MinLength(12, { message: 'A frase tem de ter pelo menos 12 caracteres.' })
  @MaxLength(256)
  passphrase: string;
}

export class RestoreBackupDto {
  // Um backup da lista…
  @IsOptional()
  @Matches(/^intristock-backup-\d{8}-\d{6}\.tar\.gpg$/)
  name?: string;

  // …ou o ficheiro carregado (o id que o upload devolveu)
  @IsOptional()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  upload?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(256)
  passphrase: string;
}
