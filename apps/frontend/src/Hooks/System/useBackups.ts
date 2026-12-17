import { useEffect, useRef, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { BASE_URL } from '../../config/urls';
import { getErrorMessage } from '../useAsyncRequest';

export type Backup_Action = 'create' | 'restore' | 'delete';
export type Backup_Task_State = 'idle' | 'queued' | 'running' | 'success' | 'failed';

export interface Backup_Task {
  id: string | null;
  action: Backup_Action | null;
  state: Backup_Task_State;
  step: string | null;
  message: string | null;
  file: string | null;
  by: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  log: string[];
}

export interface Backup_Entry {
  name: string;
  version: string | null;
  createdAt: string | null;
  by: string | null;
  garage: boolean;
  size: number;
  foreign: boolean;
}

interface Backup_Overview {
  enabled: boolean;
  backups: Backup_Entry[];
  task: Backup_Task;
}

const POLL_MS = 2000;
const active = (task: Backup_Task | null) => task?.state === 'queued' || task?.state === 'running';

/**
 * Os backups da instalação (Definições → Backups). Quem os faz é a VM (o root), por isso
 * cada ação é um pedido que se acompanha de 2 em 2 s. A meio de uma reposição o backend
 * pára e volta: uma falha de rede aí não é erro, é a app a reiniciar (`restarting`).
 */
export const useBackups = () => {
  const [overview, setOverview] = useState<Backup_Overview | null>(null);
  const [task, setTask] = useState<Backup_Task | null>(null);
  const [restarting, setRestarting] = useState(false);
  const [error, setError] = useState('');
  const timer = useRef<number | null>(null);
  const alive = useRef(true);

  const stop = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };

  const load = async () => {
    try {
      const response = await http.get<Backup_Overview>(End_Points.System_Backups_Endpoint());
      if (!alive.current) return;
      setOverview(response.data);
      setTask(response.data.task);
      setError('');
      return response.data;
    } catch (requestError) {
      if (alive.current) setError(getErrorMessage(requestError));
    }
  };

  const poll = async () => {
    if (!alive.current) return;
    try {
      const response = await http.get<Backup_Task>(End_Points.System_Backups_Status_Endpoint());
      if (!alive.current) return;
      setTask(response.data);
      setRestarting(false);
      if (!active(response.data)) {
        stop();
        await load();
        return;
      }
    } catch {
      setRestarting(true);
    }
    if (alive.current) timer.current = window.setTimeout(poll, POLL_MS);
  };

  const follow = (next: Backup_Task) => {
    setTask(next);
    stop();
    timer.current = window.setTimeout(poll, POLL_MS);
  };

  useEffect(() => {
    alive.current = true;
    // Um pedido que já estava a correr (outra janela, a página recarregou) continua a ver-se
    http
      .get<Backup_Overview>(End_Points.System_Backups_Endpoint())
      .then((response) => {
        if (!alive.current) return;
        setOverview(response.data);
        setTask(response.data.task);
        if (active(response.data.task)) timer.current = window.setTimeout(poll, POLL_MS);
      })
      .catch((requestError) => {
        if (alive.current) setError(getErrorMessage(requestError));
      });
    return () => {
      alive.current = false;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const create = async (passphrase: string) => {
    const response = await http.post<Backup_Task>(End_Points.System_Backups_Endpoint(), { passphrase });
    follow(response.data);
  };

  // O ficheiro vai direto para o disco da VM; `onProgress` de 0 a 1
  const upload = async (file: File, onProgress: (fraction: number) => void) => {
    const form = new FormData();
    form.append('file', file);
    const response = await http.post<{ upload: string; size: number }>(End_Points.System_Backups_Upload_Endpoint(), form, {
      timeout: 0,
      onUploadProgress: (event) => {
        if (event.total) onProgress(event.loaded / event.total);
      },
    });
    return response.data.upload;
  };

  const restore = async (source: { name?: string; upload?: string }, passphrase: string) => {
    const response = await http.post<Backup_Task>(End_Points.System_Backups_Restore_Endpoint(), { ...source, passphrase });
    follow(response.data);
  };

  const remove = async (name: string) => {
    const response = await http.delete<Backup_Task>(End_Points.System_Backup_Endpoint(name));
    follow(response.data);
  };

  const downloadUrl = (name: string) => `${BASE_URL}${End_Points.System_Backup_Download_Endpoint(name)}`;

  return { overview, task, restarting, error, busy: active(task), create, upload, restore, remove, downloadUrl, reload: load };
};
