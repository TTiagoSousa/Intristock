import { useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { SOFTWARE_CHANGED_EVENT } from './useSoftware';

export interface Software_Menu_Item {
  id: string;
  name: string;
  slug: string;
  color: number;
}

// Em cache por empresa: abrir e fechar a área não volta a pedir (só um software gravado)
const cache = new Map<string, Software_Menu_Item[]>();
const pending = new Map<string, Promise<Software_Menu_Item[]>>();

const load = (companyId: string, fresh = false): Promise<Software_Menu_Item[]> => {
  const cached = cache.get(companyId);
  if (cached && !fresh) return Promise.resolve(cached);
  const running = pending.get(companyId);
  if (running && !fresh) return running;
  const request = http
    .get<Software_Menu_Item[]>(End_Points.Company_Software_Endpoint(companyId))
    .then((response) => {
      const items = response.data.map(({ id, name, slug, color }) => ({ id, name, slug, color }));
      cache.set(companyId, items);
      return items;
    })
    .finally(() => pending.delete(companyId));
  pending.set(companyId, request);
  return request;
};

/**
 * O software da empresa para o menu (uma secção por software, na área Software). Só pede com
 * `enabled` (o módulo ligado e quem o pode ver); um erro deixa o menu sem eles.
 */
export const useSoftwareMenu = (companyId: string | undefined, enabled: boolean) => {
  const [items, setItems] = useState<{ companyId: string; items: Software_Menu_Item[] } | null>(null);

  useEffect(() => {
    if (!companyId || !enabled) return;
    let cancelled = false;
    const apply = (fresh: boolean) =>
      load(companyId, fresh)
        .then((list) => {
          if (!cancelled) setItems({ companyId, items: list });
        })
        .catch(() => undefined);
    void apply(false);
    const refresh = () => void apply(true);
    window.addEventListener(SOFTWARE_CHANGED_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(SOFTWARE_CHANGED_EVENT, refresh);
    };
  }, [companyId, enabled]);

  return enabled && items && items.companyId === companyId ? items.items : [];
};
