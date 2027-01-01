import type { Google_Connection } from '../../../../Hooks/Companies/useGoogle';

/** A cor da pílula do estado de uma conta Google. */
export const connectionTone = (connection: Pick<Google_Connection, 'status'>) =>
  connection.status === 'error' ? 'Bad' : connection.status === 'paused' ? '' : 'Ok';
