import { Injectable } from '@nestjs/common';
import { getVersionOverview, listReleases } from './helpers/getVersionOverview';
import { getPublicReleases } from './helpers/getPublicReleases';
import { noteLanguage } from './helpers/getReleases';
import { requestUpdate } from './helpers/requestUpdate';
import { readUpdateStatus } from './helpers/updateFiles';
import { getBackupOverview } from './helpers/getBackupOverview';
import { openBackup, readBackupTask } from './helpers/backupFiles';
import { requestBackupCreate } from './helpers/requestBackupCreate';
import { requestBackupRestore } from './helpers/requestBackupRestore';
import { requestBackupDelete } from './helpers/requestBackupDelete';
import { saveBackupUpload } from './helpers/saveBackupUpload';

@Injectable()
export class SystemService {
  version(lang?: string) {
    return getVersionOverview(noteLanguage(lang));
  }

  releases(force: boolean, lang?: string) {
    return listReleases(force, noteLanguage(lang));
  }

  publicReleases(lang?: string) {
    return getPublicReleases(noteLanguage(lang));
  }

  update(version: string) {
    return requestUpdate(version);
  }

  updateStatus() {
    return readUpdateStatus();
  }

  backups() {
    return getBackupOverview();
  }

  backupStatus() {
    return readBackupTask();
  }

  createBackup(passphrase: string, by: string) {
    return requestBackupCreate(passphrase, by);
  }

  uploadBackup(file: { path: string; size: number } | undefined) {
    return saveBackupUpload(file);
  }

  restoreBackup(source: { name?: string; upload?: string }, passphrase: string, by: string) {
    return requestBackupRestore(source, passphrase, by);
  }

  openBackup(name: string) {
    return openBackup(name);
  }

  deleteBackup(name: string, by: string) {
    return requestBackupDelete(name, by);
  }
}
