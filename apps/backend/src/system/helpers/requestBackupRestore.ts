import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { join } from 'path';
import {
  assertBackupsReady,
  BACKUP_NAME_RE,
  exportsDir,
  readBackupTask,
  UPLOAD_ID_RE,
  uploadsDir,
  writeBackupRequest,
} from './backupFiles';

/**
 * Pede a reposição de um backup: um da lista (`name`) ou um carregado (`upload`). A
 * instalação toda volta a ser a do backup — os utilizadores, as empresas, as ligações e
 * as chaves —, por isso a sessão de quem pede pode deixar de valer no fim.
 */
export async function requestBackupRestore(
  source: { name?: string; upload?: string },
  passphrase: string,
  by: string,
) {
  await assertBackupsReady();
  if (Boolean(source.name) === Boolean(source.upload)) {
    throw new BadRequestException('Escolhe um backup da lista ou carrega um ficheiro.');
  }
  if (source.name) {
    if (!BACKUP_NAME_RE.test(source.name)) throw new BadRequestException('Backup inválido.');
    const exists = await fs.stat(join(exportsDir(), source.name)).catch(() => null);
    if (!exists?.isFile()) throw new NotFoundException('Esse backup já não existe.');
  } else {
    const dir = uploadsDir();
    if (!source.upload || !UPLOAD_ID_RE.test(source.upload) || !dir) throw new BadRequestException('Ficheiro inválido.');
    const exists = await fs.stat(join(dir, `${source.upload}.tar.gpg`)).catch(() => null);
    if (!exists?.isFile()) throw new NotFoundException('O ficheiro carregado já não existe: carrega-o outra vez.');
  }
  await writeBackupRequest({
    action: 'restore',
    id: randomUUID(),
    ...(source.name ? { name: source.name } : { upload: source.upload as string }),
    by,
    passphrase: Buffer.from(passphrase, 'utf8').toString('base64'),
  });
  return readBackupTask(0);
}
