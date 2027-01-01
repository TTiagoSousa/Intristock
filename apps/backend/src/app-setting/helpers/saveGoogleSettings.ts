import { BadRequestException } from '@nestjs/common';
import { encryptSecret, secretContext } from 'src/utils/crypto/secret-box';
import { PrismaAppSettingRepository } from '../repositories/prisma/prisma-app-setting-repository';
import { SaveGoogleSettingsDto } from '../dto/save-google-settings.dto';
import {
  GOOGLE_CLIENT_ID_KEY,
  GOOGLE_CLIENT_SECRET_KEY,
} from './googleSettingKeys';
import { getGoogleSettings } from './getGoogleSettings';

/**
 * Grava o cliente OAuth do Google. O segredo em branco mantém o que estava, mas só com o
 * mesmo Client ID: outro cliente pede o segredo dele.
 */
export async function saveGoogleSettings(
  dto: SaveGoogleSettingsDto,
  repository: PrismaAppSettingRepository,
) {
  const clientId = dto.clientId.trim();
  const secret = dto.clientSecret?.trim();
  if (!secret) {
    const current = await getGoogleSettings(repository);
    if (!current.hasSecret)
      throw new BadRequestException('Falta o segredo do cliente');
    if (current.clientId !== clientId)
      throw new BadRequestException(
        'Mudaste o Client ID: escreve o segredo dele',
      );
  }
  const entries = [
    { key: GOOGLE_CLIENT_ID_KEY, value: clientId, encrypted: false },
  ];
  if (secret)
    entries.push({
      key: GOOGLE_CLIENT_SECRET_KEY,
      value: encryptSecret(
        secret,
        secretContext('app_setting', GOOGLE_CLIENT_SECRET_KEY, 'value'),
      ),
      encrypted: true,
    });
  await repository.upsertMany(entries);
  return getGoogleSettings(repository);
}
