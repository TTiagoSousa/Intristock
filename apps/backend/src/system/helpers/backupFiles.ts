import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'crypto';
import { createReadStream, promises as fs } from 'fs';
import { join } from 'path';
import { readUpdateStatus } from './updateFiles';

/**
 * Os backups pedidos na app (deploy/proxmox/backup-task.sh). Como nas atualizações, o
 * backend corre sem privilégios: escreve o pedido em `SYSTEM_BACKUPS_DIR/request` (e os
 * ficheiros que se carregam em `uploads/`) e uma unit .path do systemd (root) faz o resto.
 * O root deixa os backups cifrados em `SYSTEM_STATE_DIR/exports` (cada um com um `.json`
 * ao lado) e o estado em `backup-task.json` / `backup-task.log`; a app só os lê.
 *
 * Sem SYSTEM_BACKUPS_DIR (desenvolvimento) os backups na app estão desligados.
 */
export function backupsDir(): string | null {
  return process.env.SYSTEM_BACKUPS_DIR || null;
}

function stateDir(): string {
  return process.env.SYSTEM_STATE_DIR || '/var/lib/intristock-state';
}

export function exportsDir(): string {
  return join(stateDir(), 'exports');
}

export function uploadsDir(): string | null {
  const dir = backupsDir();
  return dir ? join(dir, 'uploads') : null;
}

export const BACKUP_NAME_RE = /^intristock-backup-\d{8}-\d{6}\.tar\.gpg$/;
export const UPLOAD_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type BackupAction = 'create' | 'restore' | 'delete';
export type BackupTaskState = 'idle' | 'queued' | 'running' | 'success' | 'failed';

export interface BackupTask {
  id: string | null;
  action: BackupAction | null;
  state: BackupTaskState;
  step: string | null;
  message: string | null;
  file: string | null;
  by: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  log: string[];
}

export interface BackupEntry {
  name: string;
  version: string | null;
  createdAt: string | null;
  by: string | null;
  // Os documentos (o Garage) vão dentro
  garage: boolean;
  size: number;
  // De outra instalação (copiado para cá à mão)
  foreign: boolean;
}

const IDLE: BackupTask = {
  id: null,
  action: null,
  state: 'idle',
  step: null,
  message: null,
  file: null,
  by: null,
  startedAt: null,
  finishedAt: null,
  log: [],
};

const ESC = String.fromCharCode(27);
const ANSI_COLOURS = new RegExp(`${ESC}\\[[0-9;]*m`, 'g');

/** O pedido à espera de o root lhe pegar: só o id e a ação (a frase não sai daqui). */
async function readPendingRequest(): Promise<Pick<BackupTask, 'id' | 'action'> | null> {
  const dir = backupsDir();
  if (!dir) return null;
  const raw = await fs.readFile(join(dir, 'request'), 'utf8').catch(() => null);
  if (raw === null) return null;
  const value = (key: string) =>
    raw
      .split('\n')
      .find((line) => line.startsWith(`${key}=`))
      ?.slice(key.length + 1) ?? null;
  return { id: value('id'), action: value('action') as BackupAction | null };
}

export async function readBackupTask(logLines = 40): Promise<BackupTask> {
  if (!backupsDir()) return IDLE;
  const raw = await fs.readFile(join(stateDir(), 'backup-task.json'), 'utf8').catch(() => null);
  let task: BackupTask = { ...IDLE };
  if (raw?.trim()) {
    try {
      task = { ...IDLE, ...(JSON.parse(raw) as Partial<BackupTask>), log: [] };
    } catch {
      // a meio de ser escrito: fica para a leitura seguinte
    }
  }

  const pending = await readPendingRequest();
  if (pending && task.state !== 'running') {
    task = { ...IDLE, ...pending, state: 'queued' };
  }

  if (logLines > 0 && !pending) {
    const log = await fs.readFile(join(stateDir(), 'backup-task.log'), 'utf8').catch(() => '');
    task.log = log
      .replace(ANSI_COLOURS, '')
      .split('\n')
      .filter((line) => line.trim())
      .slice(-logLines);
  }
  return task;
}

/** Escreve o pedido de uma vez (o root nunca lê meio ficheiro), só para a app. */
export async function writeBackupRequest(fields: Record<string, string>): Promise<void> {
  const dir = backupsDir();
  if (!dir) throw new Error('Backups are disabled');
  const body = Object.entries(fields)
    // Uma quebra de linha num valor seria outra linha do pedido
    .map(([key, value]) => `${key}=${value.replace(/[\r\n]/g, ' ')}`)
    .join('\n');
  const tmp = join(dir, `.request-${process.pid}`);
  await fs.writeFile(tmp, `${body}\n`, { mode: 0o600 });
  await fs.rename(tmp, join(dir, 'request'));
}

export async function listBackups(installId: string | null): Promise<BackupEntry[]> {
  const dir = exportsDir();
  const names = await fs.readdir(dir).catch(() => [] as string[]);
  const entries = await Promise.all(
    names
      .filter((name) => BACKUP_NAME_RE.test(name))
      .map(async (name): Promise<BackupEntry | null> => {
        const stat = await fs.stat(join(dir, name)).catch(() => null);
        if (!stat?.isFile()) return null;
        let meta: Partial<BackupEntry & { install: string }> = {};
        const raw = await fs.readFile(join(dir, `${name}.json`), 'utf8').catch(() => null);
        if (raw) {
          try {
            meta = JSON.parse(raw) as typeof meta;
          } catch {
            // sem o .json mostra-se só o nome e o tamanho
          }
        }
        return {
          name,
          version: meta.version || null,
          createdAt: meta.createdAt || stat.mtime.toISOString(),
          by: meta.by || null,
          garage: meta.garage === true,
          size: stat.size,
          foreign: Boolean(installId && meta.install && meta.install !== installId),
        };
      }),
  );
  return entries
    .filter((entry): entry is BackupEntry => entry !== null)
    .sort((a, b) => b.name.localeCompare(a.name));
}

export async function openBackup(name: string) {
  const path = join(exportsDir(), name);
  const stat = await fs.stat(path).catch(() => null);
  if (!stat?.isFile()) return null;
  return { size: stat.size, stream: createReadStream(path) };
}

/** O id desta instalação, como o backup-task.sh o escreve (os primeiros 16 do sha256 do machine-id). */
export async function readInstallId(): Promise<string | null> {
  const id = await fs.readFile('/etc/machine-id', 'utf8').catch(() => null);
  return id === null ? null : createHash('sha256').update(id).digest('hex').slice(0, 16);
}

/**
 * Só um pedido de cada vez, e nunca durante uma atualização (o backup-task.sh usa o mesmo
 * lock e recusava-o). Sem a VM, 503.
 */
export async function assertBackupsReady() {
  if (!backupsDir()) {
    throw new ServiceUnavailableException('Os backups na app só funcionam na instalação da VM.');
  }
  const task = await readBackupTask(0);
  if (task.state === 'queued' || task.state === 'running') {
    throw new ConflictException('Já há um backup a correr: espera que acabe.');
  }
  const update = (await readUpdateStatus(0)).state;
  if (update === 'queued' || update === 'running') {
    throw new ConflictException('Há uma atualização a correr: tenta quando acabar.');
  }
}
