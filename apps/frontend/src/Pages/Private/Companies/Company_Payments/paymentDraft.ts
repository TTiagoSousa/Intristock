import type { PartyType, PaymentStatus, PaymentType } from '../../../../Hooks/Companies/useCompanyPayments';
import { emptyLine, type Draft_Line } from './paymentForm';

// O formulário de um pagamento novo, guardado ao sair para criar um fornecedor ou
// um item (a página inteira) e reposto ao voltar. Os ficheiros escolhidos não
// cabem aqui (um File não se guarda) e têm de se escolher outra vez.
export interface Payment_Draft {
  savedAt: number;
  partyType: PartyType;
  paymentType: PaymentType;
  supplierId: string;
  fromBankAccountId: string;
  toBankAccountId: string;
  memberId: string;
  memberPayKey: string;
  currencyId: string;
  companyAmount: string;
  paymentDate: string;
  status: PaymentStatus;
  reference: string;
  description: string;
  amount: string;
  lines: Draft_Line[];
  selectedTaxIds: string[];
  pricesIncludeTax: boolean;
  // O software e a categoria (módulo `software`); os rascunhos de antes não os têm
  softwareId?: string;
  softwareCategory?: string;
}

// Um rascunho mais velho do que isto já não se repõe
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

const storageKey = (companyId: string) => `intristock-payment-draft.${companyId}`;

export const savePaymentDraft = (companyId: string, draft: Omit<Payment_Draft, 'savedAt'>) => {
  try {
    sessionStorage.setItem(storageKey(companyId), JSON.stringify({ ...draft, savedAt: Date.now() }));
  } catch {
    // Sem armazenamento (modo privado, cheio): volta-se ao formulário vazio
  }
};

/** O rascunho guardado desta empresa, se houver e for recente (não o apaga). */
export const readPaymentDraft = (companyId: string): Payment_Draft | null => {
  try {
    const raw = sessionStorage.getItem(storageKey(companyId));
    if (!raw) return null;
    const draft = JSON.parse(raw) as Payment_Draft;
    if (!draft || typeof draft.savedAt !== 'number' || Date.now() - draft.savedAt > MAX_AGE_MS) return null;
    // As linhas ganham chaves novas (o contador das linhas recomeça a cada carregamento)
    return { ...draft, lines: (draft.lines ?? []).map((line) => ({ ...line, key: emptyLine().key })) };
  } catch {
    return null;
  }
};

export const clearPaymentDraft = (companyId: string) => {
  try {
    sessionStorage.removeItem(storageKey(companyId));
  } catch {
    // nada a fazer
  }
};

export const hasPaymentDraft = (companyId: string) => readPaymentDraft(companyId) !== null;
