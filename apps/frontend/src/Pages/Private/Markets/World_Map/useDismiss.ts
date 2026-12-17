import { useEffect, type RefObject } from 'react';

/** Fecha um menu aberto com o Esc ou com um clique fora dele (o das Camadas e o das definições do mapa). */
export const useDismiss = (open: boolean, rootRef: RefObject<HTMLElement | null>, close: () => void) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open, rootRef, close]);
};
