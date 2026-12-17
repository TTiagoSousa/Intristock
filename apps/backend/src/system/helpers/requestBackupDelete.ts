import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { join } from 'path';
import { assertBackupsReady, BACKUP_NAME_RE, exportsDir, readBackupTask, writeBackupRequest } from './backupFiles';

/** Pede que se apague um backup da lista (a pasta é do root: é ele que o apaga). */
export async function requestBackupDelete(name: string, by: string) {
  await assertBackupsReady();
  if (!BACKUP_NAME_RE.test(name)) throw new BadRequestException('Backup inválido.');
  const exists = await fs.stat(join(exportsDir(), name)).catch(() => null);
  if (!exists?.isFile()) throw new NotFoundException('Esse backup já não existe.');
  await writeBackupRequest({ action: 'delete', id: randomUUID(), name, by });
  return readBackupTask(0);
}
