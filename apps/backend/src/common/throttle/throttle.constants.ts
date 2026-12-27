// Os limites de pedidos (S4, S12). Os contadores ficam em memória: numa instalação
// self-host há um só processo do backend.

// O login: por IP e conta, e por IP sozinho (quem tenta várias contas)
export const LOGIN_LIMIT = { limit: 5, ttl: 60_000 };
export const LOGIN_IP_LIMIT = { limit: 20, ttl: 60_000 };

// As APIs pagas ou partilhadas, por utilizador
export const GOODS_PRICES_LIMIT = { limit: 10, ttl: 60 * 60_000 };
export const DAY_RATES_LIMIT = { limit: 30, ttl: 60_000 };
export const CANDLES_LIMIT = { limit: 120, ttl: 60_000 };
export const DOWNLOADS_LIMIT = { limit: 20, ttl: 60_000 };
// O mapa do mundo (GDELT): a página volta a pedir de 15 em 15 min
export const WORLD_EVENTS_LIMIT = { limit: 30, ttl: 60_000 };
// As bases militares (Wikidata): na primeira leitura a página pede de 5 em 5 s até estarem prontas
export const MILITARY_BASES_LIMIT = { limit: 30, ttl: 60_000 };
// Os cabos submarinos (TeleGeography): os traçados e a ficha de cada cabo que se clica
export const SUBMARINE_CABLES_LIMIT = { limit: 60, ttl: 60_000 };
// As sanções por país (EU Sanctions Map)
export const SANCTIONS_LIMIT = { limit: 30, ttl: 60_000 };
// Os focos de incêndio (NASA FIRMS)
export const FIRES_LIMIT = { limit: 30, ttl: 60_000 };
// As ameaças informáticas (o mapa volta a pedir de 10 em 10 s enquanto localiza os IPs)
export const CYBER_THREATS_LIMIT = { limit: 30, ttl: 60_000 };

// O GitHub (o token de cada ligação): validar uma chave e o «Atualizar» das issues
export const GITHUB_CHECK_LIMIT = { limit: 10, ttl: 60_000 };
export const GITHUB_SYNC_LIMIT = { limit: 6, ttl: 60_000 };

// Correr um workflow à mão e repetir uma execução
export const WORKFLOW_RUN_LIMIT = { limit: 20, ttl: 60_000 };

// Por omissão, para as rotas que usem um destes guards sem dizer o limite
export const DEFAULT_THROTTLE = { name: 'default', limit: 60, ttl: 60_000 };

export const THROTTLE_MESSAGE = 'Demasiados pedidos. Espera um pouco e tenta outra vez.';
