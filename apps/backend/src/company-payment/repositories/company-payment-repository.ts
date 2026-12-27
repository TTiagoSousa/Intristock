import {
  CompanyMember,
  CompanyMemberPay,
  CompanyPayment,
  CompanyPaymentItem,
  CompanyPaymentTax,
  Prisma,
} from 'src/generated/prisma/client/client';
import { StockGuard } from 'src/company-stock/repositories/company-stock-repository';

/** A linha do registo de alterações, gravada na transação da operação (`recordCompanyAudit`). */
export type PaymentAuditHook = (tx: Prisma.TransactionClient, payment: CompanyPayment) => Promise<void>;

export interface CompanyPaymentTaxInput {
  taxId: string;
  calculationType: string;
  rate: number;
  netAmount?: number;
  taxAmount?: number;
  totalAmount?: number;
}

// O `totalPrice` já vem calculado do helper — o repositório não faz contas
export interface CompanyPaymentItemInput {
  itemId: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export type CompanyPaymentWithLines = CompanyPayment & {
  taxes: CompanyPaymentTax[];
  items: CompanyPaymentItem[];
};

// Uma linha de um item de stock dá entrada; uma de um item de imobilizado
// cria um ativo. Os dois nascem da mesma compra, na mesma transação.
export interface CompanyStockMovementInput {
  itemId: string;
  type: string;
  quantity: number;
  unitCost: number | null;
}

export interface CompanyAssetInput {
  itemId: string;
  name: string;
  category: string;
  acquisitionValue: number;
  depreciationRate: number;
}

// O que está ligado a um pagamento concluído e conta-o como pago: a liquidação
// (o cliente pagou as horas) ou o payout (a empresa pagou-as à pessoa) do banco
// de horas, o ganho de quem confirmou que o recebeu e a despesa pessoal «da
// empresa» que o criou
export interface PaymentSettledLinks {
  settlement: { id: string; clientId: string } | null;
  payout: {
    id: string;
    personId: string;
    personalIncome: { id: string; userId: string } | null;
  } | null;
  memberIncome: { id: string; userId: string } | null;
  expense: { id: string } | null;
}

// O que se desfaz quando o pagamento deixa de estar concluído (o mesmo do apagar)
export interface PaymentUnsettle {
  // Sai, com as alocações (as horas voltam a estar por pagar), com o trinco do cliente
  settlement?: { id: string; clientId: string };
  // Sai, com as alocações, com o trinco da pessoa
  payout?: { id: string; personId: string };
  // Os ganhos pessoais que saem (os de quem desfaz)
  deleteIncomeIds: string[];
  // A despesa pessoal fica, sem a ligação
  unlinkExpenseId?: string;
}

// Uma alteração a um pagamento já gravado. Além dos campos, pode levar o
// rasto atrás: concluir um rascunho cria stock e ativos, tirá-lo de concluído
// apaga-os. Tudo na mesma transação.
export interface CompanyPaymentChange {
  data: {
    description?: string;
    reference?: string;
    paymentDate?: Date;
    status?: string;
    supplierId?: string;
    fromBankAccountId?: string;
    toBankAccountId?: string;
    exchangeRate?: number;
    rateSource?: string;
    softwareId?: string | null;
    softwareCategory?: string | null;
  };
  occurredAt?: Date;
  // A taxa mudou num pagamento concluído: o custo das entradas de stock e o
  // valor dos ativos que ele criou multiplicam-se por isto (taxa nova ÷ antiga)
  rescale?: number;
  clearEffects: boolean;
  effects: { stockMovements: CompanyStockMovementInput[]; assets: CompanyAssetInput[] } | null;
  currencyId: string;
  // Passa a concluído um pagamento de um período de salário: confirma-se, com o trinco do
  // período, que nenhum outro o pagou (senão a alteração não se faz e devolve `null`)
  memberPeriod?: { memberPayId: string; period: string };
  // Deixou de estar concluído: o que o contava como pago desfaz-se na mesma transação
  unsettle?: PaymentUnsettle;
  // O saldo do stock (e o custo das saídas de uma venda), visto com os itens trancados
  stockGuard?: StockGuard;
  // O registo de alterações, na mesma transação
  audit?: PaymentAuditHook;
}

export interface CompanyPaymentRepository {
  createWithLines(data: {
    companyId: string;
    paymentType: string;
    partyType: string;
    supplierId?: string;
    memberId?: string;
    memberPayId?: string;
    memberPayPeriod?: string;
    softwareId?: string;
    softwareCategory?: string;
    fromBankAccountId?: string;
    toBankAccountId?: string;
    amount: number;
    currencyId: string;
    exchangeRate: number;
    rateSource: string;
    description?: string;
    reference?: string;
    paymentDate: Date;
    status?: string;
    taxes: CompanyPaymentTaxInput[];
    items: CompanyPaymentItemInput[];
    // `null` quando o período do salário (`memberPayId` + `memberPayPeriod`) já está pago
  }): Promise<CompanyPaymentWithLines | null>;
  findMember(companyId: string, memberId: string): Promise<CompanyMember | null>;
  // Um software da empresa (o `softwareId` de um pagamento tem de ser dela)
  findSoftware(
    companyId: string,
    softwareId: string,
  ): Promise<{ id: string } | null>;
  findMemberPay(memberId: string, memberPayId: string): Promise<CompanyMemberPay | null>;
  // Um pagamento concluído que já pagou esse período desse salário
  findPaidMemberPeriod(memberPayId: string, period: string): Promise<CompanyPayment | null>;
  // Apaga um pagamento acabado de criar quando o que vinha a seguir falhou
  discard(companyId: string, id: string): Promise<boolean>;
  findById(id: string): Promise<CompanyPayment | null>;
  // As linhas vêm junto: é delas que se re-derivam o stock e os ativos quando
  // um rascunho passa a concluído
  findByIdWithItems(id: string): Promise<(CompanyPayment & { items: CompanyPaymentItem[] }) | null>;
  updateWithEffects(id: string, change: CompanyPaymentChange): Promise<CompanyPaymentWithLines | null>;
  findAllByCompanyId(
    companyId: string,
    pagination: { skip: number; take: number },
    filters?: CompanyPaymentListFilters,
  ): Promise<PaginatedCompanyPayments>;
  findForMonthlyTotals(
    companyId: string,
    filters: MonthlyTotalsFilters,
  ): Promise<
    Pick<
      CompanyPayment,
      'amount' | 'exchangeRate' | 'paymentDate' | 'paymentType'
    >[]
  >;
  delete(id: string): Promise<void>;
}

// Os filtros da lista dos pagamentos (já validados no DTO)
export interface CompanyPaymentListFilters {
  q?: string;
  paymentType?: string;
  status?: string;
  // Os dias, YYYY-MM-DD, inclusive
  from?: string;
  to?: string;
  supplierId?: string;
  supplierGroupId?: string;
  // De origem ou de destino
  bankAccountId?: string;
  currencyId?: string;
  softwareId?: string;
  sort?: 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
}

// Os filtros do gráfico dos pagamentos por mês
export interface MonthlyTotalsFilters {
  from: Date;
  // O último dia (inclusive)
  until: Date;
  statuses: string[];
  supplierId?: string;
  supplierGroupId?: string;
}

// O total é o número de pagamentos da empresa, não o desta página — é dele que
// o frontend tira quantas páginas existem
export interface PaginatedCompanyPayments {
  items: CompanyPayment[];
  total: number;
}
