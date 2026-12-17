import { Injectable } from '@nestjs/common';
import {
  BASE_CLASS_ROOTS,
  WikidataBaseRow,
  WikidataLabel,
} from '../helpers/militaryBaseTypes';

const ENDPOINT = 'https://query.wikidata.org/sparql';
// O Wikidata pede um User-Agent que diga quem é (sem ele recusa)
const USER_AGENT =
  'IntriStock (self-hosted; https://github.com/TTiagoSousa/Intristock)';
// O limite do serviço é 60 s por consulta
const TIMEOUT_MS = 90_000;

// Os países que já não existem (a União Soviética, a Jugoslávia…) não contam: senão a base parece estrangeira
// Tudo o que é base militar (ou subclasse) com coordenadas e ainda aberto (sem data de fim nem de encerramento)
const BASES_WHERE = `
  ?base wdt:P31 ?type; wdt:P625 ?coord.
  ?type wdt:P279* wd:Q245016.
  FILTER NOT EXISTS { ?base wdt:P576 [] }
  FILTER NOT EXISTS { ?base wdt:P3999 [] }`;

const BASES_QUERY = `SELECT ?base ?type ?coord ?country ?operator ?operatorCountry ?ptArticle ?enArticle WHERE {
  ${BASES_WHERE}
  OPTIONAL { ?base wdt:P17 ?country. FILTER NOT EXISTS { ?country wdt:P576 [] } }
  OPTIONAL {
    ?base wdt:P137 ?operator.
    OPTIONAL { ?operator wdt:P17 ?operatorCountry. FILTER NOT EXISTS { ?operatorCountry wdt:P576 [] } }
  }
  OPTIONAL { ?ptArticle schema:about ?base; schema:isPartOf <https://pt.wikipedia.org/> }
  OPTIONAL { ?enArticle schema:about ?base; schema:isPartOf <https://en.wikipedia.org/> }
}`;

// Os nomes (pt e en) de uma lista de coisas: as bases, os países e os operadores, aos blocos
const LABELS_BATCH = 2000;
// Sem nome em pt nem em en (muitas só o têm na língua do país), vale o de uma destas
const OTHER_LANGUAGES = ['mul', 'es', 'fr', 'de', 'it', 'nl', 'pl', 'sv', 'ru']
  .map((lang) => `"${lang}"`)
  .join(', ');
const labelsQuery = (
  ids: string[],
) => `SELECT ?item (SAMPLE(?ptLabel) AS ?pt) (SAMPLE(?enLabel) AS ?en) (SAMPLE(?otherLabel) AS ?other) WHERE {
  VALUES ?item { ${ids.map((id) => `wd:${id}`).join(' ')} }
  OPTIONAL { ?item rdfs:label ?ptLabel FILTER(lang(?ptLabel) = "pt") }
  OPTIONAL { ?item rdfs:label ?enLabel FILTER(lang(?enLabel) = "en") }
  OPTIONAL { ?item rdfs:label ?otherLabel FILTER(lang(?otherLabel) IN (${OTHER_LANGUAGES})) }
} GROUP BY ?item`;

// As classes de base que descendem de cada raiz que decide o tipo
const CLASSES_QUERY = `SELECT ?type ?root WHERE {
  VALUES ?root { ${Object.keys(BASE_CLASS_ROOTS)
    .map((id) => `wd:${id}`)
    .join(' ')} }
  ?type wdt:P279* ?root.
  ?type wdt:P279* wd:Q245016.
}`;

export const qid = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

/** As bases militares do Wikidata (consultas SPARQL públicas, sem chave; os dados são CC0). */
@Injectable()
export class WikidataRepository {
  async bases(): Promise<WikidataBaseRow[]> {
    return (await this.select(BASES_QUERY)) as unknown as WikidataBaseRow[];
  }

  /** Os nomes em pt e en (o en, se faltar, noutra língua; os ids Q…), aos blocos de `LABELS_BATCH`, 3 de cada vez. */
  async labels(ids: string[]): Promise<Map<string, WikidataLabel>> {
    const labels = new Map<string, WikidataLabel>();
    const batches: string[][] = [];
    for (let start = 0; start < ids.length; start += LABELS_BATCH)
      batches.push(ids.slice(start, start + LABELS_BATCH));
    const worker = async () => {
      for (let batch = batches.shift(); batch; batch = batches.shift())
        for (const row of await this.select(labelsQuery(batch)))
          labels.set(qid(row.item), {
            pt: row.pt,
            en: row.en ?? row.other,
          });
    };
    await Promise.all([worker(), worker(), worker()]);
    return labels;
  }

  /** Classe → as raízes de `BASE_CLASS_ROOTS` de que é subclasse (ou ela própria). */
  async classRoots(): Promise<Map<string, Set<string>>> {
    const roots = new Map<string, Set<string>>();
    for (const row of await this.select(CLASSES_QUERY)) {
      const type = qid(row.type);
      const set = roots.get(type) ?? new Set<string>();
      set.add(qid(row.root));
      roots.set(type, set);
    }
    return roots;
  }

  private async select(query: string): Promise<Record<string, string>[]> {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/sparql-results+json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': USER_AGENT,
      },
      body: new URLSearchParams({ query }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Wikidata: HTTP ${response.status}`);
    // Uma consulta que passa do tempo já respondeu 200: o erro vem a meio do corpo, que deixa de ser JSON
    const body = await response.text();
    let json: { results: { bindings: Record<string, { value: string }>[] } };
    try {
      json = JSON.parse(body) as typeof json;
    } catch {
      throw new Error(
        body.includes('TimeoutException')
          ? 'Wikidata: a consulta passou do tempo'
          : 'Wikidata: resposta inválida',
      );
    }
    return json.results.bindings.map((binding) =>
      Object.fromEntries(
        Object.entries(binding).map(([key, cell]) => [key, cell.value]),
      ),
    );
  }
}
