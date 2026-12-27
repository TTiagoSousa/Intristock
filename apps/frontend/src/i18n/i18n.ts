import i18n, { type BackendModule } from 'i18next';
import { initReactI18next } from 'react-i18next';

type Json = Record<string, unknown>;
type Loader = () => Promise<{ default: Json }>;

// Cada língua num ficheiro à parte, que só se descarrega quando faz falta: a do
// arranque antes do primeiro ecrã (ver `i18nReady`) e a outra ao mudar de língua
// (o `changeLanguage` espera por ela, por isso nunca se veem as chaves)
const LOADERS: Record<string, Loader> = {
  pt: () => import('../Locales/pt/translation.json'),
  en: () => import('../Locales/en/translation.json'),
};

/**
 * Os textos das áreas grandes, à parte do ficheiro principal: só se descarregam
 * com a área (o `loadTranslations` dos barris em `Imports/privatePages`). Entram
 * no mesmo namespace, debaixo da mesma chave (`trading.x` continua `trading.x`);
 * as poucas que o esqueleto usa (o menu, as migalhas) ficam no principal.
 */
const BUNDLES = {
  trading: {
    pt: () => import('../Locales/pt/trading.json'),
    en: () => import('../Locales/en/trading.json'),
  },
  timeTracking: {
    pt: () => import('../Locales/pt/timeTracking.json'),
    en: () => import('../Locales/en/timeTracking.json'),
  },
  software: {
    pt: () => import('../Locales/pt/software.json'),
    en: () => import('../Locales/en/software.json'),
  },
  invoices: {
    pt: () => import('../Locales/pt/invoices.json'),
    en: () => import('../Locales/en/invoices.json'),
  },
  projects: {
    pt: () => import('../Locales/pt/projects.json'),
    en: () => import('../Locales/en/projects.json'),
  },
  workflows: {
    pt: () => import('../Locales/pt/workflows.json'),
    en: () => import('../Locales/en/workflows.json'),
  },
  // A produção, e a página de um ativo e a configuração do stock (na área dos ativos e do stock)
  production: {
    pt: () => import('../Locales/pt/production.json'),
    en: () => import('../Locales/en/production.json'),
  },
} satisfies Record<string, Record<string, Loader>>;

export type Translation_Bundle = keyof typeof BUNDLES;

const FALLBACK = 'pt';

// Os textos que alguma área já pediu: uma língua que se carregue a seguir (outra
// língua, a de recurso) já os traz
const wanted = new Set<Translation_Bundle>();
// Que textos já estão em que língua (`trading|en`)
const added = new Set<string>();

const bundleOf = (name: Translation_Bundle, language: string): Loader | undefined =>
  (BUNDLES[name] as Record<string, Loader>)[language];

// O ficheiro principal com os textos das áreas pedidas, cada um debaixo da sua chave
const withBundles = async (language: string, core: Json) => {
  const names = [...wanted].filter((name) => bundleOf(name, language));
  const parts = await Promise.all(names.map(async (name) => [name, (await bundleOf(name, language)!()).default] as const));
  const merged: Json = { ...core };
  for (const [name, data] of parts) {
    merged[name] = { ...((core[name] as Json | undefined) ?? {}), ...data };
    added.add(`${name}|${language}`);
  }
  return merged;
};

const lazyTranslations: BackendModule = {
  type: 'backend',
  init: () => {},
  read: (language, _namespace, callback) => {
    const load = LOADERS[language];
    if (!load) return callback(null, {});
    load()
      .then((module) => withBundles(language, module.default))
      .then(
        (data) => callback(null, data),
        (error) => callback(error, null),
      );
  },
};

const addBundle = async (name: Translation_Bundle, language: string) => {
  const load = bundleOf(name, language);
  if (!load || added.has(`${name}|${language}`)) return;
  const data = (await load()).default;
  i18n.addResourceBundle(language, 'translation', { [name]: data }, true, true);
  added.add(`${name}|${language}`);
};

const pending = new Map<Translation_Bundle, Promise<void>>();

/**
 * Os textos de uma área (`trading`, `timeTracking`) nas línguas
 * já carregadas. A página da área só aparece depois (os barris esperam por ela).
 */
export const loadTranslations = (name: Translation_Bundle): Promise<void> => {
  const known = pending.get(name);
  if (known) return known;
  wanted.add(name);
  const languages = Object.keys(i18n.store?.data ?? {});
  const promise = Promise.all(languages.map((language) => addBundle(name, language))).then(
    () => undefined,
    (error) => {
      // Falhou (a rede): a próxima página da área tenta outra vez
      pending.delete(name);
      throw error;
    },
  );
  pending.set(name, promise);
  return promise;
};

// Uma língua que acabou de chegar enquanto uma área pedia os seus textos
i18n.on('loaded', (loaded) => {
  for (const language of Object.keys(loaded)) for (const name of wanted) void addBundle(name, language).catch(() => {});
});

const stored = localStorage.getItem('language');
const initial = stored && LOADERS[stored] ? stored : FALLBACK;

// Resolve quando a língua ativa já está carregada. A de recurso (o pt) só vem
// depois do primeiro ecrã: as duas têm as mesmas chaves, por isso quase nunca
// faz falta, e não atrasa o arranque em inglês
export const i18nReady = i18n
  .use(lazyTranslations)
  .use(initReactI18next)
  .init({
    lng: initial,
    fallbackLng: initial === FALLBACK ? FALLBACK : false,
    supportedLngs: Object.keys(LOADERS),
    load: 'languageOnly',
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });

void i18nReady.then(() => {
  if (initial === FALLBACK) return;
  const enableFallback = () => {
    i18n.options.fallbackLng = [FALLBACK];
    void i18n.loadLanguages(FALLBACK);
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(enableFallback, { timeout: 3000 });
  else setTimeout(enableFallback, 1500);
});

// O <html lang> acompanha a língua escolhida — é por ele que o browser escolhe
// a hifenização, o corretor e a voz dos leitores de ecrã
document.documentElement.lang = i18n.language;

i18n.on('languageChanged', (lng) => {
  localStorage.setItem('language', lng);
  document.documentElement.lang = lng;
});

export default i18n;
