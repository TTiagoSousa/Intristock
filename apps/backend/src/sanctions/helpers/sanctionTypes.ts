/** Que tipo de medidas um regime tem (as do EU Sanctions Map juntas por tema, para o ecrã). */
export const SANCTION_CATEGORIES = [
  'assets',
  'travel',
  'arms',
  'finance',
  'trade',
  'energy',
  'transport',
  'services',
  'other',
] as const;
export type SanctionCategory = (typeof SANCTION_CATEGORIES)[number];

/**
 * O peso das sanções num país, o do regime mais forte: `targeted` só pessoas e entidades (bens congelados, entrada
 * proibida), `arms` com embargo de armas, `sectoral` com medidas sobre a economia (finanças, comércio, energia…).
 */
export type SanctionLevel = 'targeted' | 'arms' | 'sectoral';

export interface SanctionRegime {
  id: number;
  // O país pelo código ISO numérico (o id do país no mapa) e o alfa-2
  country: string | null;
  countryCode: string;
  // Quem o adotou: a UE, a ONU (que a UE aplica) ou as duas
  by: ('EU' | 'UN')[];
  // O nome oficial, em inglês (como vem da UE)
  title: string;
  categories: SanctionCategory[];
  level: SanctionLevel;
  measures: number;
  // Quando acaba se não for renovado (ms; nulo nos da ONU, que não têm data)
  expiresAt: number | null;
  url: string;
}

export interface SanctionsResponse {
  updatedAt: number;
  regimes: SanctionRegime[];
}

// O que o EU Sanctions Map devolve (só o que se usa)
export interface EuSanctionsRegime {
  id: number;
  type: number;
  specification: string;
  expiration: number | null;
  adopted_by?: { data?: { title?: string } | null } | null;
  country?: { data?: { code?: string } | [] | null } | null;
  measures?: { data?: { type?: { data?: { id?: number } } }[] } | null;
}
