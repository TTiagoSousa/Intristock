import { Notification, Prisma } from 'src/generated/prisma/client/client';

export type NotificationKind =
  | 'version_installed'
  | 'version_available'
  // O último backup da VM falhou (só os admins)
  | 'backup_failed'
  // O último backup bom da VM tem mais de 26 h, ou não há nenhum (só os admins)
  | 'backup_stale'
  // Convites para uma empresa e as respostas (a quem gere os membros)
  | 'company_invite'
  | 'company_invite_answered'
  // Propostas de salário ou recibo verde e as respostas (a quem gere os salários)
  | 'member_pay_proposed'
  | 'member_pay_answered'
  // A empresa registou que pagou (um salário, um recibo, horas): a pessoa confirma que recebeu
  | 'member_paid'
  | 'member_payment_confirmed'
  // Uma lead do call center chegou à hora de voltar a ligar (a quem a tem atribuída)
  | 'lead_callback_due'
  // A taxa variável de uma conta poupança chegou à revisão (escrever o valor novo do indexante)
  | 'savings_rate_review'
  // Um depósito a prazo acaba daqui a uns dias (sem renovação)
  | 'savings_maturity';

/** O estado de um aviso que pede uma resposta (os outros ficam nulos). */
export type NotificationActionStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'done';

export interface CreateNotificationsInput {
  userIds: string[];
  kind: NotificationKind;
  data: Prisma.InputJsonValue;
  link: string | null;
  actionStatus?: NotificationActionStatus | null;
}

export interface NotificationRepository {
  findMany(userId: string, take: number): Promise<Notification[]>;
  countUnread(userId: string): Promise<number>;
  markRead(id: string, userId: string): Promise<void>;
  markAllRead(userId: string): Promise<void>;
  findUserIds(adminsOnly: boolean): Promise<string[]>;
  createMany(input: CreateNotificationsInput): Promise<number>;
}
