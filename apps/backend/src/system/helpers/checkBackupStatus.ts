import { readFile } from 'fs/promises';
import { NotificationService } from 'src/notification/notification.service';
import { PrismaSystemRepository } from '../repositories/prisma/prisma-system-repository';
import { updatesDir } from './updateFiles';

export const ANNOUNCED_BACKUP_FAILURE_KEY = 'system.announcedBackupFailure';
// O último backup bom (ou `missing`) de que já se avisou que estava velho
export const ANNOUNCED_BACKUP_STALE_KEY = 'system.announcedBackupStale';

// O backup corre todos os dias às 03:30: com mais de 26 h o de hoje não correu (ou falhou
// sem chegar a escrever o backup.json)
export const BACKUP_MAX_AGE_MS = 26 * 60 * 60 * 1000;

// O que o deploy/proxmox/backup.sh escreve no fim de cada backup (do root, a app só lê)
const DEFAULT_BACKUP_STATUS_FILE = '/var/lib/intristock-state/backup.json';

interface BackupStatus {
  state?: string;
  label?: string;
  message?: string;
  at?: string;
  // O último backup diário (sem rótulo) que correu bem; os backup.json de antes não o têm
  lastOkAt?: string | null;
}

export type BackupAlert =
  | { kind: 'backup_failed'; at: string }
  // `lastOkAt` nulo: não há backup.json (ou nenhum backup bom) numa VM instalada
  | { kind: 'backup_stale'; lastOkAt: string | null };

type SettingsRepository = Pick<PrismaSystemRepository, 'readSetting' | 'writeSetting'>;
type Notifier = Pick<NotificationService, 'notify'>;

export function backupStatusFile(): string {
  return process.env.BACKUP_STATUS_FILE || DEFAULT_BACKUP_STATUS_FILE;
}

/** Instalado na VM: a unit do systemd põe o SYSTEM_UPDATES_DIR (em desenvolvimento não há). */
function installedOnVm(): boolean {
  return Boolean(updatesDir());
}

function validDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function readStatus(): Promise<BackupStatus | 'missing' | null> {
  let raw: string;
  try {
    raw = await readFile(backupStatusFile(), 'utf8');
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' : null;
  }
  try {
    return JSON.parse(raw) as BackupStatus;
  } catch {
    // A meio de ser escrito (o backup.sh troca-o de uma vez, mas um erro de leitura não
    // é um backup em falta): fica para a próxima volta
    return null;
  }
}

/**
 * Vê o `backup.json` e avisa os administradores, cada coisa uma vez só:
 * - `backup_failed`: o último backup falhou (pela hora da falha);
 * - `backup_stale`: o último backup diário bom tem mais de 26 h ou, numa VM instalada,
 *   não há `backup.json` (pelo último bom, ou `missing`: volta a avisar quando outro
 *   backup bom também ficar velho).
 * Em desenvolvimento (sem SYSTEM_UPDATES_DIR) um ficheiro em falta não avisa. Devolve o
 * aviso dado, ou nulo.
 */
export async function checkBackupStatus(
  repository: SettingsRepository,
  notifications: Notifier,
  now: Date = new Date(),
): Promise<BackupAlert | null> {
  const status = await readStatus();
  if (status === null) return null;
  if (status === 'missing') {
    if (!installedOnVm()) return null;
    return announceStale(repository, notifications, null);
  }

  if (status.state === 'failed') {
    // Uma falha é avisada pela hora dela; a idade do último bom fica para quando voltar a
    // correr bem (senão eram dois avisos pela mesma coisa)
    const at = validDate(status.at);
    if (!at) return null;
    const announced = validDate(await repository.readSetting(ANNOUNCED_BACKUP_FAILURE_KEY));
    if (announced && announced.getTime() >= at.getTime()) return null;

    await repository.writeSetting(ANNOUNCED_BACKUP_FAILURE_KEY, at.toISOString());
    await notifications.notify({
      kind: 'backup_failed',
      data: {
        at: at.toISOString(),
        label: status.label ?? null,
        message: status.message ?? null,
      },
      link: null,
      adminsOnly: true,
    });
    return { kind: 'backup_failed', at: at.toISOString() };
  }

  // Um backup.json de antes do lastOkAt: vale a hora do último que correu bem
  const lastOk = validDate(status.lastOkAt) ?? (status.state === 'ok' ? validDate(status.at) : null);
  if (lastOk && now.getTime() - lastOk.getTime() <= BACKUP_MAX_AGE_MS) return null;
  if (!lastOk && !installedOnVm()) return null;
  return announceStale(repository, notifications, lastOk);
}

async function announceStale(
  repository: SettingsRepository,
  notifications: Notifier,
  lastOk: Date | null,
): Promise<BackupAlert | null> {
  const marker = lastOk ? lastOk.toISOString() : 'missing';
  if ((await repository.readSetting(ANNOUNCED_BACKUP_STALE_KEY)) === marker) return null;

  await repository.writeSetting(ANNOUNCED_BACKUP_STALE_KEY, marker);
  await notifications.notify({
    kind: 'backup_stale',
    data: { lastOkAt: lastOk ? lastOk.toISOString() : null },
    link: null,
    adminsOnly: true,
  });
  return { kind: 'backup_stale', lastOkAt: lastOk ? lastOk.toISOString() : null };
}
