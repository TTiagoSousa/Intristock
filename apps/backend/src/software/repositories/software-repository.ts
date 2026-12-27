import {
  CompanySoftware,
  CompanySoftwareComponent,
  CompanySoftwareLabel,
} from 'src/generated/prisma/client/client';

export interface SoftwareInput {
  name: string;
  slug: string;
  kind: string;
  status?: string;
  pricingModel?: string | null;
  tagline?: string | null;
  description?: string;
  color?: number;
  ownerId?: string | null;
  techStack?: string[];
  license?: string | null;
  audience?: string | null;
  currentVersion?: string | null;
  website?: string | null;
  docsUrl?: string | null;
  supportEmail?: string | null;
  startedAt?: Date | null;
  launchedAt?: Date | null;
}

export interface SoftwareComponentInput {
  name: string;
  kind: string;
  status?: string;
  url?: string | null;
  storeUrl?: string | null;
  version?: string | null;
  notes?: string;
}

/** O responsável de um software (e cada pessoa que o pode ser). */
export interface SoftwarePerson {
  id: string;
  fullName: string;
  email: string;
}

export type SoftwareLabelView = Pick<
  CompanySoftwareLabel,
  'id' | 'name' | 'color'
>;

/** Um software com o responsável e as etiquetas (a lista e a página). */
export type SoftwareView = CompanySoftware & {
  owner: SoftwarePerson | null;
  labels: { label: SoftwareLabelView }[];
};

export type SoftwareListRow = SoftwareView & {
  _count: { payments: number; repositories: number; components: number };
};

export type SoftwareDetailRow = SoftwareView & {
  components: CompanySoftwareComponent[];
};

/** Um pagamento de um software, com o que a página mostra e as contas precisam. */
export interface SoftwarePaymentRow {
  id: string;
  paymentType: string;
  partyType: string;
  status: string;
  amount: number;
  exchangeRate: number;
  paymentDate: Date;
  description: string | null;
  reference: string | null;
  softwareCategory: string | null;
  currency: { id: string; shortCode: string; symbol: string };
  supplier: { id: string; name: string; slug: string } | null;
}

/** A soma (`amount × exchangeRate`) dos pagamentos concluídos de um tipo, categoria e mês. */
export interface SoftwarePaymentSum {
  paymentType: string;
  softwareCategory: string | null;
  month: string;
  total: number;
  count: number;
}

/** Um pagamento de um software qualquer da empresa (o painel). */
export interface CompanySoftwarePaymentRow {
  softwareId: string;
  paymentType: string;
  status: string;
  amount: number;
  exchangeRate: number;
  paymentDate: Date;
  softwareCategory: string | null;
}

export interface SoftwareRepository {
  findAll(companyId: string): Promise<SoftwareListRow[]>;
  findById(companyId: string, id: string): Promise<CompanySoftware | null>;
  findBySlug(companyId: string, slug: string): Promise<CompanySoftware | null>;
  findDetail(id: string): Promise<SoftwareDetailRow>;
  create(
    data: SoftwareInput & { companyId: string; createdById: string },
    labelIds: string[],
  ): Promise<CompanySoftware>;
  update(
    id: string,
    data: Partial<SoftwareInput>,
    labelIds?: string[],
  ): Promise<CompanySoftware>;
  delete(id: string): Promise<void>;
  // Uma página dos pagamentos (os mais recentes primeiro) e quantos são ao todo
  findPayments(
    softwareId: string,
    page: { skip: number; take: number },
  ): Promise<{ items: SoftwarePaymentRow[]; total: number }>;
  // As somas dos concluídos na base, por tipo, categoria e mês (para as contas da página)
  sumPayments(softwareId: string): Promise<SoftwarePaymentSum[]>;
  findCompanyPayments(companyId: string): Promise<CompanySoftwarePaymentRow[]>;
  findRepositories(softwareId: string): Promise<
    {
      id: string;
      fullName: string;
      htmlUrl: string;
      private: boolean;
      watched: boolean;
      description: string | null;
      issuesSyncedAt: Date | null;
      connection: {
        id: string;
        name: string;
        accountLogin: string;
        canWriteIssues: boolean;
        paused: boolean;
        pollMinutes: number;
        lastError: string | null;
      };
    }[]
  >;
  findCompanyCurrency(
    companyId: string,
  ): Promise<{ id: string; shortCode: string; symbol: string } | null>;

  // As issues e os PRs abertos no GitHub de cada software (o painel)
  findOpenIssues(
    companyId: string,
  ): Promise<{ softwareId: string; kind: string; status: string }[]>;

  // As pessoas que podem ser responsáveis: o dono e os membros ativos com conta
  findPeople(companyId: string, ownerUserId: string): Promise<SoftwarePerson[]>;

  // As etiquetas da empresa
  findLabels(
    companyId: string,
  ): Promise<(SoftwareLabelView & { _count: { software: number } })[]>;
  countLabels(companyId: string, ids: string[]): Promise<number>;
  findLabel(companyId: string, id: string): Promise<SoftwareLabelView | null>;
  createLabel(data: {
    companyId: string;
    name: string;
    color: number;
  }): Promise<SoftwareLabelView>;
  updateLabel(
    id: string,
    data: { name?: string; color?: number },
  ): Promise<SoftwareLabelView>;
  deleteLabel(id: string): Promise<void>;

  // As partes de um software
  findComponents(softwareId: string): Promise<CompanySoftwareComponent[]>;
  findComponent(
    softwareId: string,
    id: string,
  ): Promise<CompanySoftwareComponent | null>;
  createComponent(
    softwareId: string,
    data: SoftwareComponentInput,
  ): Promise<CompanySoftwareComponent>;
  updateComponent(
    id: string,
    data: Partial<SoftwareComponentInput>,
  ): Promise<CompanySoftwareComponent>;
  deleteComponent(id: string): Promise<void>;
  reorderComponents(ids: string[]): Promise<void>;
}
