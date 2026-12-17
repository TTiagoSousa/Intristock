import { randomUUID } from 'crypto';
import { assertBackupsReady, readBackupTask, writeBackupRequest } from './backupFiles';

/**
 * Pede um backup da instalação toda (a base, a configuração com a ENCRYPTION_KEY e os
 * documentos), cifrado com a frase. A frase vai em base64 no pedido, que só a app e o
 * root leem, e sai de lá logo que o root lhe pega; não fica guardada em lado nenhum.
 */
export async function requestBackupCreate(passphrase: string, by: string) {
  await assertBackupsReady();
  await writeBackupRequest({
    action: 'create',
    id: randomUUID(),
    by,
    passphrase: Buffer.from(passphrase, 'utf8').toString('base64'),
  });
  return readBackupTask(0);
}
