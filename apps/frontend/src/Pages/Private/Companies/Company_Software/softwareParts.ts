import type {
  Software_Component,
  Software_Component_Kind,
  Software_Component_Payload,
  Software_Status,
} from '../../../../Hooks/Companies/useSoftware';

// Uma parte no formulário: as que já existem têm o id; as novas só a chave do ecrã
export interface Part_Draft {
  key: string;
  id?: string;
  name: string;
  kind: Software_Component_Kind;
  status: Software_Status;
  url: string;
  storeUrl: string;
  version: string;
  notes: string;
}

let nextKey = 0;
const newKey = () => `part-${++nextKey}`;

export const draftOf = (component: Software_Component): Part_Draft => ({
  key: component.id,
  id: component.id,
  name: component.name,
  kind: component.kind,
  status: component.status,
  url: component.url ?? '',
  storeUrl: component.storeUrl ?? '',
  version: component.version ?? '',
  notes: component.notes,
});

export const emptyPart = (): Part_Draft => ({
  key: newKey(),
  name: '',
  kind: 'web',
  status: 'development',
  url: '',
  storeUrl: '',
  version: '',
  notes: '',
});

export const partPayload = (part: Part_Draft): Software_Component_Payload => ({
  name: part.name.trim(),
  kind: part.kind,
  status: part.status,
  url: part.url.trim() || null,
  storeUrl: part.storeUrl.trim() || null,
  version: part.version.trim() || null,
  notes: part.notes.trim(),
});

const samePart = (component: Software_Component, payload: Software_Component_Payload) =>
  component.name === payload.name &&
  component.kind === payload.kind &&
  component.status === payload.status &&
  (component.url ?? null) === payload.url &&
  (component.storeUrl ?? null) === payload.storeUrl &&
  (component.version ?? null) === payload.version &&
  component.notes === payload.notes;

interface Parts_Api {
  create: (payload: Software_Component_Payload) => Promise<{ id: string }>;
  update: (id: string, payload: Software_Component_Payload) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  reorder: (ids: string[]) => Promise<unknown>;
}

/**
 * Grava as partes do formulário: apaga as que saíram, corrige as mudadas, cria as novas (entram
 * no fim) e, se a ordem do ecrã não é essa, muda-a.
 */
export async function saveParts(original: Software_Component[], parts: Part_Draft[], api: Parts_Api) {
  const kept = new Set(parts.flatMap((part) => (part.id ? [part.id] : [])));
  for (const component of original) if (!kept.has(component.id)) await api.remove(component.id);

  const ids: string[] = [];
  const created: string[] = [];
  for (const part of parts) {
    const payload = partPayload(part);
    if (part.id) {
      const component = original.find((item) => item.id === part.id);
      if (component && !samePart(component, payload)) await api.update(part.id, payload);
      ids.push(part.id);
    } else {
      const component = await api.create(payload);
      created.push(component.id);
      ids.push(component.id);
    }
  }

  const serverOrder = [...original.filter((item) => kept.has(item.id)).map((item) => item.id), ...created];
  if (ids.join() !== serverOrder.join()) await api.reorder(ids);
}
