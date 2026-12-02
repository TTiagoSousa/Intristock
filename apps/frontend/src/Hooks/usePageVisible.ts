import { useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
};

const getSnapshot = () => !document.hidden;

/**
 * Se o separador está à vista. Para os ciclos de polling feitos com `setTimeout`
 * (um pedido agenda o seguinte), que o `useVisibleInterval` não serve: com ele
 * nas dependências, o ciclo para escondido e volta a pedir ao voltar.
 */
export const usePageVisible = () => useSyncExternalStore(subscribe, getSnapshot, () => true);
