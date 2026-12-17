/* eslint-disable react-refresh/only-export-components -- o provider e o hook dele ficam juntos, como nos outros contextos */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import http from '../Service/httpService';
import { End_Points } from '../Service/endPoints';
import type { Platform } from '../Hooks/usePlatforms';

type Platform_Type = Platform['type'];

interface Platforms_Entry {
  platforms: Platform[] | null;
  failed: boolean;
}

interface Platforms_Context_Type {
  // A lista de um conjunto de tipos ('' = todas), pedida da primeira vez que alguém a quer
  entries: Record<string, Platforms_Entry>;
  request: (key: string) => void;
}

const PlatformsContext = createContext<Platforms_Context_Type | undefined>(undefined);

/**
 * O catálogo das plataformas em cache, por tipo (`GET /platform?type=bank`): o
 * formulário de uma conta bancária, as definições da empresa e a escolha da
 * corretora partilham o pedido em vez de o repetirem a cada popover. Só se pede
 * quando alguém o usa (o login não tem sessão para ele).
 */
export function PlatformsProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Record<string, Platforms_Entry>>({});
  const pending = useRef(new Set<string>());

  const request = useCallback((key: string) => {
    if (pending.current.has(key)) return;
    pending.current.add(key);
    http
      .get<Platform[]>(End_Points.Platforms_Endpoint(), { params: key ? { type: key } : undefined })
      .then((response) => setEntries((current) => ({ ...current, [key]: { platforms: response.data, failed: false } })))
      .catch(() => {
        // Falhou: a próxima vez que alguém a pedir tenta outra vez
        pending.current.delete(key);
        setEntries((current) => ({ ...current, [key]: { platforms: current[key]?.platforms ?? null, failed: true } }));
      });
  }, []);

  return <PlatformsContext.Provider value={{ entries, request }}>{children}</PlatformsContext.Provider>;
}

/** As plataformas dos tipos pedidos (sem tipos, todas), da cache. */
export function usePlatformsOfType(types?: Platform_Type[]) {
  const context = useContext(PlatformsContext);
  if (context === undefined) throw new Error('usePlatforms must be used within a PlatformsProvider');
  const key = types?.length ? [...types].sort().join(',') : '';
  const { entries, request } = context;
  const entry = entries[key];

  useEffect(() => {
    if (!entry?.platforms) request(key);
  }, [entry?.platforms, key, request]);

  return { platforms: entry?.platforms ?? [], loading: !entry?.platforms && !entry?.failed };
}
