// As listas fechadas do módulo `software`: o que o DTO aceita e o frontend mostra

export const SOFTWARE_KINDS = [
  'web',
  'mobile',
  'desktop',
  'api',
  'selfhost',
  'automation',
  'other',
] as const;
export type SoftwareKind = (typeof SOFTWARE_KINDS)[number];

export const SOFTWARE_STATUSES = [
  'idea',
  'development',
  'beta',
  'live',
  'discontinued',
] as const;
export type SoftwareStatus = (typeof SOFTWARE_STATUSES)[number];

export const SOFTWARE_PRICING_MODELS = [
  'free',
  'subscription',
  'one_time',
  'freemium',
  'selfhost_license',
  'internal',
] as const;
export type SoftwarePricingModel = (typeof SOFTWARE_PRICING_MODELS)[number];

/**
 * A categoria de um pagamento de um software (`CompanyPayment.softwareCategory`): os custos
 * (o registo na loja, o domínio, o servidor…) e as receitas (as vendas, as subscrições).
 */
export const SOFTWARE_PAYMENT_CATEGORIES = [
  'store_registration',
  'domain',
  'hosting',
  'services',
  'license',
  'marketing',
  'sale',
  'subscription',
  'other',
] as const;
export type SoftwarePaymentCategory =
  (typeof SOFTWARE_PAYMENT_CATEGORIES)[number];

/** As partes de um software (`CompanySoftwareComponent.kind`): o site, as apps, o servidor… */
export const SOFTWARE_COMPONENT_KINDS = [
  'web',
  'android',
  'ios',
  'desktop',
  'backend',
  'api',
  'extension',
  'cli',
  'selfhost',
  'other',
] as const;
export type SoftwareComponentKind = (typeof SOFTWARE_COMPONENT_KINDS)[number];

/** Quantas cores há para um software e uma etiqueta (os tokens `software-color-0..7`, `software-label-0..7`). */
export const SOFTWARE_COLOR_COUNT = 8;

/** Os slugs que são caminhos do módulo (`/software/todos` é a lista): um software com esse nome leva contador. */
export const RESERVED_SOFTWARE_SLUGS = ['todos'];

/** No máximo, por software: as tecnologias, as etiquetas e as partes. */
export const SOFTWARE_MAX_TECH = 30;
export const SOFTWARE_MAX_LABELS = 20;
export const SOFTWARE_MAX_COMPONENTS = 50;

/**
 * O estado de uma issue ou PR no IntriStock (`GithubIssue.status`), à parte do do GitHub
 * (`state`): fechar no GitHub passa a `done` (menos as canceladas) e reabrir volta a `todo`.
 */
export const GITHUB_ISSUE_STATUSES = [
  'backlog',
  'todo',
  'in_progress',
  'review',
  'done',
  'cancelled',
] as const;
export type GithubIssueStatus = (typeof GITHUB_ISSUE_STATUSES)[number];
