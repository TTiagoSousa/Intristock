import { dedupeEvents } from './parseGdeltEvents';
import {
  WORLD_EVENT_WINDOWS,
  WorldEvent,
  WorldEventsResponse,
  WorldEventWindow,
} from './worldEventTypes';

const QUARTER_MS = 15 * 60_000;

// Quantos vão para o browser de cada janela (os de mais menções): a de 24 h e, para a de 6 h e a de 1 h não ficarem só
// com o que já teve tempo de juntar menções, também os de cada uma. A mesma notícia só vai uma vez.
export const WORLD_EVENT_LIMITS: Record<WorldEventWindow, number> = {
  1: 5_000,
  6: 10_000,
  24: 20_000,
};

const round = (value: number, places: number) =>
  Math.round(value * 10 ** places) / 10 ** places;

/**
 * As três janelas de uma vez (o browser escolhe sem voltar a pedir), num formato compacto: os textos numa tabela
 * (`strings`) e cada evento uma lista de números (`WorldEventsResponse.events`). A mesma notícia volta a aparecer
 * nos quartos de hora seguintes: fica a de mais menções.
 */
export function summarizeWorldEvents(
  files: { at: number; events: WorldEvent[] }[],
  limits: Record<WorldEventWindow, number> = WORLD_EVENT_LIMITS,
): WorldEventsResponse {
  const times = files.map((file) => file.at);
  const updatedAt = times.length ? Math.max(...times) : null;
  const events = dedupeEvents(files.flatMap((file) => file.events));
  events.sort((a, b) => b.mentions - a.mentions || b.t - a.t);

  const windows = {} as WorldEventsResponse['windows'];
  const chosen = new Set<WorldEvent>();
  for (const hours of WORLD_EVENT_WINDOWS) {
    // O primeiro quarto de hora da janela: 1 h são os últimos 4 ficheiros
    const from =
      updatedAt === null ? 0 : updatedAt - (hours * 4 - 1) * QUARTER_MS;
    const inside = events.filter((event) => event.t >= from);
    const byQuad = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const event of inside) byQuad[event.quad] += 1;
    windows[hours] = { from, total: inside.length, byQuad };
    for (const event of inside.slice(0, limits[hours])) chosen.add(event);
  }

  const strings: string[] = [];
  const index = new Map<string, number>();
  const text = (value: string) => {
    if (!value) return -1;
    let at = index.get(value);
    if (at === undefined) {
      at = strings.push(value) - 1;
      index.set(value, at);
    }
    return at;
  };

  const rows = [...chosen].map((event) => [
    event.id,
    // Minutos antes do `updatedAt`
    Math.round(((updatedAt ?? event.t) - event.t) / 60_000),
    round(event.lat, 3),
    round(event.lon, 3),
    event.quad,
    Number(event.root),
    text(event.code),
    event.mentions,
    event.goldstein,
    round(event.tone, 1),
    text(event.place),
    text(event.actor1),
    text(event.actor2),
    text(event.url),
    event.from ? round(event.from[0], 2) : null,
    event.from ? round(event.from[1], 2) : null,
    event.to ? round(event.to[0], 2) : null,
    event.to ? round(event.to[1], 2) : null,
  ]);

  return { updatedAt, windows, strings, events: rows };
}
