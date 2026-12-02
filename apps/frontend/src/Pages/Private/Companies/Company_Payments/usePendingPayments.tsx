import { useState } from 'react';
import { useCompany } from '../../../../Contexts/Company_Context';
import {
  useTimeClients,
  useTimePeople,
  useTimePending,
  type Pending_Payable,
  type Pending_Receivable,
} from '../../../../Hooks/Companies/useTimeTracking';
import Time_Settle_Popover from '../Company_Time_Tracking/Time_Settle_Popover';
import Time_Payout_Popover from '../Company_Time_Tracking/Time_Payout_Popover';

/** Uma linha pendente da lista dos pagamentos: um recebimento de um cliente ou um pagamento a uma pessoa. */
export type Pending_Payment =
  | { kind: 'receive'; key: string; date: string; name: string; row: Pending_Receivable }
  | { kind: 'pay'; key: string; date: string; name: string; row: Pending_Payable };

/**
 * Os pagamentos pendentes do banco de horas, como linhas da lista dos pagamentos: por receber, o
 * que cada cliente deve (um por mês nos que pagam ao mês, um com todas as horas nos que pagam pelas
 * horas); por pagar, as horas de cada mês que a empresa ainda não pagou a cada pessoa. A data é a
 * do último registo. `open` abre a janela que o grava («Recebido» ou «Pagar»); `popover` desenha-a.
 * Pagar uma parte (duas semanas) deixa o resto pendente.
 */
export function usePendingPayments(companyId: string | undefined, onRecorded: () => void) {
  const { can } = useCompany();
  const canManage = can('timesheet.manage');
  const { data, reload } = useTimePending(can('timesheet.view') ? companyId : undefined);
  const { data: clients, reload: reloadClients } = useTimeClients(canManage ? companyId : undefined);
  const { data: people } = useTimePeople(canManage ? companyId : undefined);
  const [open, setOpen] = useState<Pending_Payment | null>(null);

  const rows: Pending_Payment[] = [
    ...(data?.receivables ?? []).map((row) => ({
      kind: 'receive' as const,
      key: `receive|${row.clientId}|${row.period ?? ''}`,
      date: row.to,
      name: row.clientName,
      row,
    })),
    ...(data?.payables ?? []).map((row) => ({
      kind: 'pay' as const,
      key: `pay|${row.personId}|${row.period}`,
      date: row.to,
      name: row.personName,
      row,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));

  const done = () => {
    setOpen(null);
    reload();
    reloadClients();
    onRecorded();
  };

  const popover =
    !open || !companyId ? null : open.kind === 'receive' ? (
      clients &&
      people && (
        <Time_Settle_Popover
          companyId={companyId}
          clients={clients}
          people={people}
          currencyCode={open.row.currency?.shortCode ?? ''}
          initial={
            open.row.period
              ? { clientId: open.row.clientId, month: open.row.period }
              : { clientId: open.row.clientId, from: open.row.from, to: open.row.to }
          }
          onClose={() => setOpen(null)}
          onDone={done}
        />
      )
    ) : (
      people && (
        <Time_Payout_Popover
          companyId={companyId}
          people={people}
          currencyCode={open.row.currency?.shortCode ?? ''}
          initial={{ personId: open.row.personId, month: open.row.period }}
          onClose={() => setOpen(null)}
          onDone={done}
        />
      )
    );

  return { rows, canRecord: canManage, open: setOpen, popover };
}
