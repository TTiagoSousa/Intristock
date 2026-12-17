import { useEffect, useState } from 'react';

/**
 * Depois de uma falha, um número que sobe de minuto a minuto (enquanto continuar a falhar): posto nas dependências
 * do efeito que pede, volta a pedir. Sem isto, um primeiro pedido falhado deixava a camada «Sem resposta» até
 * recarregar a página, mesmo com a fonte já de volta.
 */
export const useRetryAfterFailure = (enabled: boolean, failed: boolean, ms = 60_000) => {
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled || !failed) return;
    const timer = window.setTimeout(() => setAttempt((current) => current + 1), ms);
    return () => window.clearTimeout(timer);
  }, [enabled, failed, attempt, ms]);
  return attempt;
};
