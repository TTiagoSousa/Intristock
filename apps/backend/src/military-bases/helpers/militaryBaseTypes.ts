// O tipo de uma base no mapa: aérea, naval, quartel (exército, guarnições) ou outra (radar, mísseis, postos…)
export const MILITARY_BASE_KINDS = ['air', 'naval', 'army', 'other'] as const;
export type MilitaryBaseKind = (typeof MILITARY_BASE_KINDS)[number];

/**
 * As classes do Wikidata que decidem o tipo (cada uma com as subclasses). `excluded` são as que não se mostram: os
 * postos da Gendarmerie, da Guardia Civil e dos Carabinieri (polícia, não bases), as cidades-acantonamento e os
 * quartéis antigos.
 */
export const BASE_CLASS_ROOTS: Record<string, MilitaryBaseKind | 'excluded'> = {
  Q695850: 'air', // base aérea
  Q1324633: 'naval', // base naval
  Q7619063: 'naval', // estabelecimento naval em terra
  Q331367: 'naval', // base de submarinos
  Q1745026: 'naval', // arsenal naval
  Q105622437: 'naval', // base da guarda costeira
  Q131263: 'army', // quartel
  Q88556: 'army', // guarnição
  Q5034013: 'army', // acantonamento
  Q2543279: 'army', // acantonamento
  Q136558797: 'army', // base do exército
  Q83554028: 'excluded', // quartel da Gendarmerie
  Q5645932: 'excluded', // quartel da Guardia Civil
  Q134318865: 'excluded', // quartel dos Carabinieri
  Q57178953: 'excluded', // cidade-acantonamento
  Q116257904: 'excluded', // antigo quartel
};

/** Uma linha das bases (uma por combinação de tipo, país, operador e artigo: a mesma base repete-se). */
export interface WikidataBaseRow {
  base: string;
  type: string;
  coord: string;
  country?: string;
  operator?: string;
  operatorCountry?: string;
  ptArticle?: string;
  enArticle?: string;
}

/** O nome de uma coisa do Wikidata em português e em inglês. */
export interface WikidataLabel {
  pt?: string;
  en?: string;
}

/**
 * A resposta de `GET /military-bases`, compacta como a dos acontecimentos: os textos em `strings` e cada base uma
 * lista `[qid, lon, lat, tipo (o índice em MILITARY_BASE_KINDS), nome pt, nome en, país pt, país en, operador pt,
 * operador en, estrangeira (1 = operada por outro país), artigo pt, artigo en]` — os textos pelo índice, -1 = vazio;
 * o artigo é o título na Wikipédia. `loading`: a primeira leitura ainda vai a meio (pedir outra vez daqui a pouco).
 */
export interface MilitaryBasesResponse {
  loading: boolean;
  updatedAt: number | null;
  strings: string[];
  bases: number[][];
}
