import { lisbonParts } from '../helpers/schedule/lisbonParts';
import { parseLooseNumber } from '../helpers/template/parseLooseNumber';
import { companyActionsOf } from './companyActions';
import { configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const today = () => {
  const parts = lisbonParts(new Date());
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
};

/**
 * Cria um pagamento em rascunho (a pagar ou a receber, de um fornecedor ou cliente, ou do
 * sócio) com o valor, a data (por omissão hoje), a moeda (por omissão a da empresa) e a
 * descrição, com as permissões de quem guardou o passo (`payments.create`). A referência
 * `wf:<execução>:<passo>` faz com que uma repetição não crie outro.
 */
export const companyCreateDraftPayment: NodeDefinition = {
  type: 'company.create_draft_payment',
  category: 'company',
  app: 'company',
  ports: ['out'],
  sideEffects: true,
  permissions: ['payments.create'],
  config: [
    {
      key: 'paymentType',
      kind: 'select',
      options: ['pay', 'receive'],
      default: 'pay',
      required: true,
    },
    {
      key: 'partyType',
      kind: 'select',
      options: ['supplier', 'customer', 'shareholder'],
      default: 'supplier',
      required: true,
    },
    { key: 'supplierId', kind: 'text', template: true, maxLength: 64 },
    {
      key: 'amount',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 60,
    },
    { key: 'paymentDate', kind: 'text', template: true, maxLength: 40 },
    { key: 'currencyId', kind: 'text', template: true, maxLength: 64 },
    { key: 'description', kind: 'textarea', template: true, maxLength: 1000 },
  ],
  run: async (ctx) => {
    const amount = parseLooseNumber(configText(ctx, 'amount', 60));
    if (amount === null || amount <= 0)
      throw new Error('O valor do pagamento não é um número maior que zero');
    const date = configText(ctx, 'paymentDate', 40) || today();
    if (!DAY.test(date))
      throw new Error('A data do pagamento tem de ser AAAA-MM-DD');
    const partyType = String(ctx.config.partyType ?? 'supplier');
    const supplierId = configText(ctx, 'supplierId', 64);
    if (partyType !== 'shareholder' && !supplierId)
      throw new Error('Falta o fornecedor ou cliente do pagamento');
    const input: Record<string, unknown> = {
      paymentType: ctx.config.paymentType === 'receive' ? 'receive' : 'pay',
      partyType,
      amount: Math.round(amount * 100) / 100,
      paymentDate: date,
      status: 'draft',
      reference: `wf:${ctx.originRunId}:${ctx.node.id}`.slice(0, 100),
    };
    if (partyType !== 'shareholder') input.supplierId = supplierId;
    const currencyId = configText(ctx, 'currencyId', 64);
    if (currencyId) input.currencyId = currencyId;
    const description = configText(ctx, 'description', 1000);
    if (description) input.description = description;
    ctx.signal.throwIfAborted();
    const payment = await companyActionsOf(ctx).createDraftPayment(
      ctx.actorId,
      ctx.companyId,
      input,
    );
    return {
      output: {
        paymentId: payment.id,
        created: payment.created,
        amount: input.amount,
        paymentDate: date,
      },
    };
  },
};
