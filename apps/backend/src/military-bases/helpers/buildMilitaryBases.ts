import {
  BASE_CLASS_ROOTS,
  MILITARY_BASE_KINDS,
  MilitaryBaseKind,
  MilitaryBasesResponse,
  WikidataBaseRow,
  WikidataLabel,
} from './militaryBaseTypes';

// Os de mais prioridade primeiro: uma base aérea que também é quartel fica aérea
const KIND_PRIORITY: MilitaryBaseKind[] = ['air', 'naval', 'army'];

const POINT = /^Point\(([-\d.e]+) ([-\d.e]+)\)$/i;
const qid = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

interface BaseDraft {
  types: Set<string>;
  lon: number;
  lat: number;
  country?: string;
  operator?: string;
  foreign: boolean;
  ptArticle?: string;
  enArticle?: string;
}

/**
 * Junta as linhas do Wikidata numa base cada, com o tipo pelas classes (`classRoots`: classe → as raízes de
 * `BASE_CLASS_ROOTS` de que é subclasse), e faz a resposta compacta. Uma base sai se todas as classes dela forem das
 * excluídas, se não tiver nome em pt nem em en ou se as coordenadas não se lerem.
 */
export function buildMilitaryBases(
  rows: WikidataBaseRow[],
  labels: Map<string, WikidataLabel>,
  classRoots: Map<string, Set<string>>,
  updatedAt: number,
): MilitaryBasesResponse {
  const drafts = new Map<string, BaseDraft>();
  for (const row of rows) {
    const id = qid(row.base);
    let draft = drafts.get(id);
    if (!draft) {
      const point = row.coord.match(POINT);
      if (!point) continue;
      draft = {
        types: new Set(),
        lon: Number(point[1]),
        lat: Number(point[2]),
        foreign: false,
      };
      if (!Number.isFinite(draft.lon) || !Number.isFinite(draft.lat)) continue;
      drafts.set(id, draft);
    }
    draft.types.add(qid(row.type));
    if (row.country) draft.country ??= qid(row.country);
    if (row.operator) draft.operator ??= qid(row.operator);
    if (
      row.country &&
      row.operatorCountry &&
      qid(row.country) !== qid(row.operatorCountry)
    )
      draft.foreign = true;
    if (row.ptArticle) draft.ptArticle ??= row.ptArticle;
    if (row.enArticle) draft.enArticle ??= row.enArticle;
  }

  const strings: string[] = [];
  const stringIndex = new Map<string, number>();
  const text = (value: string | undefined) => {
    if (!value) return -1;
    let index = stringIndex.get(value);
    if (index === undefined) {
      index = strings.push(value) - 1;
      stringIndex.set(value, index);
    }
    return index;
  };
  // O título do artigo, do endereço (https://pt.wikipedia.org/wiki/<título>)
  const article = (url: string | undefined) =>
    url ? text(url.slice(url.indexOf('/wiki/') + 6)) : -1;

  const bases: number[][] = [];
  for (const [id, draft] of drafts) {
    const roots = new Set<string>();
    let kept = false;
    for (const type of draft.types) {
      const typeRoots = classRoots.get(type) ?? new Set<string>();
      if ([...typeRoots].some((root) => BASE_CLASS_ROOTS[root] === 'excluded'))
        continue;
      kept = true;
      for (const root of typeRoots) roots.add(root);
    }
    if (!kept) continue;
    const name = labels.get(id);
    if (!name?.pt && !name?.en) continue;
    const kinds = new Set([...roots].map((root) => BASE_CLASS_ROOTS[root]));
    const kind = KIND_PRIORITY.find((item) => kinds.has(item)) ?? 'other';
    const country = draft.country ? labels.get(draft.country) : undefined;
    const operator = draft.operator ? labels.get(draft.operator) : undefined;
    bases.push([
      Number(id.slice(1)),
      Math.round(draft.lon * 1000) / 1000,
      Math.round(draft.lat * 1000) / 1000,
      MILITARY_BASE_KINDS.indexOf(kind),
      text(name.pt),
      text(name.en),
      text(country?.pt),
      text(country?.en),
      text(operator?.pt),
      text(operator?.en),
      draft.foreign ? 1 : 0,
      article(draft.ptArticle),
      article(draft.enArticle),
    ]);
  }
  return { loading: false, updatedAt, strings, bases };
}
