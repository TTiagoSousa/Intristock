import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  ANNOUNCED_BACKUP_FAILURE_KEY,
  ANNOUNCED_BACKUP_STALE_KEY,
  checkBackupStatus,
} from './checkBackupStatus';

const NOW = new Date('2026-12-02T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(NOW.getTime() - hours * HOUR).toISOString();

describe('checkBackupStatus', () => {
  let dir: string;
  let settings: Map<string, string>;
  let notify: jest.Mock;
  const repository = {
    readSetting: (key: string) => Promise.resolve(settings.get(key) ?? null),
    writeSetting: (key: string, value: string) => {
      settings.set(key, value);
      return Promise.resolve();
    },
  };
  const run = () => checkBackupStatus(repository, { notify } as never, NOW);
  const writeStatus = (status: object) => writeFileSync(join(dir, 'backup.json'), JSON.stringify(status));
  const env = { ...process.env };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'backup-status-'));
    process.env.BACKUP_STATUS_FILE = join(dir, 'backup.json');
    process.env.SYSTEM_UPDATES_DIR = join(dir, 'updates');
    settings = new Map();
    notify = jest.fn().mockResolvedValue(undefined);
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    process.env = { ...env };
  });

  it('does nothing when the last daily backup is recent', async () => {
    writeStatus({ state: 'ok', label: '', at: ago(2), lastOkAt: ago(2) });
    expect(await run()).toBeNull();
    expect(notify).not.toHaveBeenCalled();
  });

  it('warns once when the last good daily backup is older than 26 h', async () => {
    writeStatus({ state: 'ok', label: 'pre-v1.5.0', at: ago(1), lastOkAt: ago(27) });
    expect(await run()).toEqual({ kind: 'backup_stale', lastOkAt: ago(27) });
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'backup_stale', adminsOnly: true, data: { lastOkAt: ago(27) } }),
    );
    expect(settings.get(ANNOUNCED_BACKUP_STALE_KEY)).toBe(ago(27));

    expect(await run()).toBeNull();
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('warns again when a newer good backup also gets old', async () => {
    settings.set(ANNOUNCED_BACKUP_STALE_KEY, ago(80));
    writeStatus({ state: 'ok', label: '', at: ago(30), lastOkAt: ago(30) });
    expect(await run()).toEqual({ kind: 'backup_stale', lastOkAt: ago(30) });
  });

  it('uses the time of an ok run when backup.json has no lastOkAt (written before it)', async () => {
    writeStatus({ state: 'ok', label: '', at: ago(3) });
    expect(await run()).toBeNull();
    writeStatus({ state: 'ok', label: '', at: ago(40) });
    expect(await run()).toEqual({ kind: 'backup_stale', lastOkAt: ago(40) });
  });

  it('warns once when backup.json is missing on an installed VM', async () => {
    expect(await run()).toEqual({ kind: 'backup_stale', lastOkAt: null });
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ kind: 'backup_stale', data: { lastOkAt: null } }));
    expect(settings.get(ANNOUNCED_BACKUP_STALE_KEY)).toBe('missing');
    expect(await run()).toBeNull();
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('stays quiet in development, where there is no backup.json', async () => {
    delete process.env.SYSTEM_UPDATES_DIR;
    expect(await run()).toBeNull();
    expect(notify).not.toHaveBeenCalled();
  });

  it('warns about a failed backup once per failure, and not also as stale', async () => {
    writeStatus({ state: 'failed', at: ago(1), lastOkAt: ago(50), message: 'disk full' });
    expect(await run()).toEqual({ kind: 'backup_failed', at: ago(1) });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'backup_failed', data: { at: ago(1), label: null, message: 'disk full' } }),
    );
    expect(settings.get(ANNOUNCED_BACKUP_FAILURE_KEY)).toBe(ago(1));

    expect(await run()).toBeNull();
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('ignores a backup.json that is not valid JSON', async () => {
    writeFileSync(join(dir, 'backup.json'), '{"state":');
    expect(await run()).toBeNull();
    expect(notify).not.toHaveBeenCalled();
  });
});
