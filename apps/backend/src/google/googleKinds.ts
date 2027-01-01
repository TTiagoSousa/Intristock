/** As apps do Google que uma empresa liga: cada uma é uma ligação à parte, com os scopes dela. */
export const GOOGLE_KINDS = ['gmail', 'drive', 'tasks'] as const;
export type GoogleKind = (typeof GOOGLE_KINDS)[number];

export const GOOGLE_CONNECTION_STATUSES = [
  'active',
  'error',
  'paused',
] as const;

/** O que cada app pede ao Google. O email da conta vem sempre (é o nome da ligação). */
export const GOOGLE_SCOPES: Record<GoogleKind, string[]> = {
  // Ler, mudar etiquetas, arquivar, enviar e o lixo (não apaga de vez)
  gmail: [
    'https://www.googleapis.com/auth/gmail.modify',
    'https://www.googleapis.com/auth/gmail.labels',
    'https://www.googleapis.com/auth/userinfo.email',
  ],
  // O Drive todo (procurar, ler, criar, copiar)
  drive: [
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/userinfo.email',
  ],
  // Só as tarefas
  tasks: [
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/userinfo.email',
  ],
};
