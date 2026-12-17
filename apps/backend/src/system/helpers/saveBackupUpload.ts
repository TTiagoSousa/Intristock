import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { basename, dirname, join } from 'path';
import { uploadsDir } from './backupFiles';

/**
 * Um backup carregado para repor: o multer já o pôs no disco (na pasta da app, que o root
 * lê como ela; pode ter gigas). Fica com um uuid no nome e só fica ele: os carregados
 * antes saem. Devolve o id que o pedido de reposição leva.
 */
export async function saveBackupUpload(file: { path: string; size: number } | undefined) {
  const dir = uploadsDir();
  if (!dir) {
    if (file) await fs.rm(file.path, { force: true });
    throw new ServiceUnavailableException('Os backups na app só funcionam na instalação da VM.');
  }
  if (!file) throw new BadRequestException('Não veio nenhum ficheiro.');
  if (dirname(file.path) !== dir) {
    await fs.rm(file.path, { force: true });
    throw new BadRequestException('Ficheiro inválido.');
  }
  if (file.size === 0) {
    await fs.rm(file.path, { force: true });
    throw new BadRequestException('O ficheiro está vazio.');
  }
  const upload = randomUUID();
  const names = await fs.readdir(dir);
  await Promise.all(
    names.filter((name) => name !== basename(file.path)).map((name) => fs.rm(join(dir, name), { force: true })),
  );
  await fs.rename(file.path, join(dir, `${upload}.tar.gpg`));
  return { upload, size: file.size };
}
