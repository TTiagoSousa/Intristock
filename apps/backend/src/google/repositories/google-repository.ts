import {
  CompanyEmailRule,
  CompanyEmailRuleLabelPath,
  CompanyGoogleConnection,
  Prisma,
} from 'src/generated/prisma/client/client';

export type EmailRuleWithPaths = CompanyEmailRule & {
  labelPaths: CompanyEmailRuleLabelPath[];
};

export type GoogleConnectionWithCount = CompanyGoogleConnection & {
  _count: { emailRules: number };
};

/** Os campos de uma regra que se gravam (sem os caminhos, que vão à parte). */
export type EmailRuleFields = Omit<
  CompanyEmailRule,
  'id' | 'connectionId' | 'order' | 'createdAt' | 'updatedAt'
>;

export interface LabelPathInput {
  path: string;
  labelMode: string;
}

export interface GoogleRepository {
  findConnections(
    companyId: string,
    kind?: string,
  ): Promise<GoogleConnectionWithCount[]>;
  findConnection(
    companyId: string,
    id: string,
  ): Promise<GoogleConnectionWithCount | null>;
  findConnectionById(id: string): Promise<CompanyGoogleConnection | null>;
  findConnectionByEmail(
    companyId: string,
    kind: string,
    email: string,
  ): Promise<CompanyGoogleConnection | null>;
  createConnection(
    data: Prisma.CompanyGoogleConnectionUncheckedCreateInput,
  ): Promise<CompanyGoogleConnection>;
  updateConnection(
    id: string,
    data: Prisma.CompanyGoogleConnectionUncheckedUpdateInput,
  ): Promise<CompanyGoogleConnection>;
  deleteConnection(id: string): Promise<void>;

  findRules(connectionId: string): Promise<EmailRuleWithPaths[]>;
  findRule(
    connectionId: string,
    ruleId: string,
  ): Promise<EmailRuleWithPaths | null>;
  createRule(
    connectionId: string,
    fields: EmailRuleFields,
    labelPaths: LabelPathInput[],
  ): Promise<EmailRuleWithPaths>;
  updateRule(
    ruleId: string,
    fields: Partial<EmailRuleFields>,
    labelPaths?: LabelPathInput[],
  ): Promise<EmailRuleWithPaths>;
  deleteRule(ruleId: string): Promise<void>;
  reorderRules(connectionId: string, ids: string[]): Promise<void>;
}
