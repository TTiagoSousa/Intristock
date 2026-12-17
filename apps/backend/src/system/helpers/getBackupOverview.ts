import { backupsDir, listBackups, readBackupTask, readInstallId } from './backupFiles';

/** A página dos backups: se funcionam aqui, os que há e o pedido de agora (ou o último). */
export async function getBackupOverview() {
  const enabled = Boolean(backupsDir());
  const [backups, task] = await Promise.all([
    enabled ? readInstallId().then((id) => listBackups(id)) : Promise.resolve([]),
    readBackupTask(),
  ]);
  return { enabled, backups, task };
}
