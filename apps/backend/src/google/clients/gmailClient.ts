import { googleFetch, googleJson } from './googleFetch';

export const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

/** Em que emails corre uma volta das regras: só a caixa de entrada ou todo o email. */
export type RunScope = 'inbox' | 'all';

/** Os campos de uma regra que fazem a pesquisa do Gmail. */
export interface RuleQueryFields {
  conditionLogic: string;
  fromContains: string[];
  subjectContains: string[];
  keywords: string[];
  excludeKeywords: string[];
  matchType: string;
  hasAttachment: boolean | null;
}

function quoteIfNeeded(value: string): string {
  return /\s/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value;
}

/**
 * Uma palavra-chave como a caixa de pesquisa do Gmail a entende: várias palavras sem
 * aspas têm de aparecer todas, por qualquer ordem — `(a b c)`; entre aspas é a frase exata.
 */
function keywordTerm(value: string): string {
  const trimmed = value.trim();
  if (/^".+"$/.test(trimmed)) return trimmed;
  const words = trimmed.split(/\s+/).filter(Boolean);
  return words.length > 1 ? `(${words.join(' ')})` : (words[0] ?? '');
}

function orGroup(operator: string, values: string[]): string | null {
  const clean = values.map((value) => value.trim()).filter(Boolean);
  if (clean.length === 0) return null;
  const terms = clean.map((value) => `${operator}:${quoteIfNeeded(value)}`);
  return terms.length === 1 ? terms[0] : `(${terms.join(' OR ')})`;
}

/**
 * A pesquisa do Gmail de uma regra. A pesquisa não percebe regex: com `regex` o remetente
 * e o assunto ficam de fora (vêm os candidatos e o padrão testa-se email a email).
 */
export function buildGmailQuery(
  rule: RuleQueryFields,
  scope: RunScope,
): string {
  const clauses: string[] = [];
  if (rule.matchType !== 'regex') {
    const fromClause = orGroup('from', rule.fromContains);
    if (fromClause) clauses.push(fromClause);
    const subjectClause = orGroup('subject', rule.subjectContains);
    if (subjectClause) clauses.push(subjectClause);
  }
  const keywords = rule.keywords.map(keywordTerm).filter(Boolean);
  if (keywords.length > 0)
    clauses.push(
      keywords.length === 1 ? keywords[0] : `(${keywords.join(' OR ')})`,
    );

  let query =
    clauses.length === 0
      ? ''
      : rule.conditionLogic === 'any' && clauses.length > 1
        ? `(${clauses.join(' OR ')})`
        : clauses.join(' ');
  for (const excluded of rule.excludeKeywords.map(keywordTerm).filter(Boolean))
    query += ` -${excluded}`;
  if (rule.hasAttachment === true) query += ' has:attachment';
  if (rule.hasAttachment === false) query += ' -has:attachment';
  if (scope === 'inbox') query += ' in:inbox';
  return query.trim();
}

export interface MessageRef {
  id: string;
  threadId: string;
}

/** As mensagens de uma pesquisa (as mais recentes primeiro), até `cap`. */
export async function listMessageRefs(
  accessToken: string,
  query: string,
  cap: number,
): Promise<MessageRef[]> {
  const refs: MessageRef[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      maxResults: String(Math.min(100, cap - refs.length)),
    });
    if (query) params.set('q', query);
    if (pageToken) params.set('pageToken', pageToken);
    const data = await googleJson<{
      messages?: MessageRef[];
      nextPageToken?: string;
    }>(
      await googleFetch(`${GMAIL_API_BASE}/messages?${params}`, accessToken),
      'O Gmail não listou os emails',
    );
    for (const message of data.messages ?? []) {
      refs.push({ id: message.id, threadId: message.threadId });
      if (refs.length >= cap) break;
    }
    pageToken = refs.length < cap ? data.nextPageToken : undefined;
  } while (pageToken);
  return refs;
}

interface GmailHeader {
  name: string;
  value: string;
}

const headerOf = (headers: GmailHeader[], name: string) =>
  headers.find((header) => header.name.toLowerCase() === name.toLowerCase())
    ?.value ?? '';

/** Enviado em massa: List-Id, List-Unsubscribe ou Precedence: bulk/list. */
const isBulkHeaders = (headers: GmailHeader[]) =>
  Boolean(headerOf(headers, 'List-Id').trim()) ||
  Boolean(headerOf(headers, 'List-Unsubscribe').trim()) ||
  /^(bulk|list)$/i.test(headerOf(headers, 'Precedence').trim());

const METADATA_HEADERS = [
  'From',
  'To',
  'Subject',
  'Date',
  'List-Id',
  'List-Unsubscribe',
  'Precedence',
];

/** Um email sem o corpo: os cabeçalhos, o excerto e o estado. */
export interface MessageOverview {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  isBulk: boolean;
  unread: boolean;
  inInbox: boolean;
  labelIds: string[];
  receivedAt: Date | null;
}

export async function getMessageOverview(
  accessToken: string,
  id: string,
): Promise<MessageOverview> {
  const params = new URLSearchParams({ format: 'metadata' });
  for (const name of METADATA_HEADERS) params.append('metadataHeaders', name);
  const data = await googleJson<{
    id: string;
    threadId: string;
    snippet?: string;
    labelIds?: string[];
    internalDate?: string;
    payload?: { headers?: GmailHeader[] };
  }>(
    await googleFetch(
      `${GMAIL_API_BASE}/messages/${encodeURIComponent(id)}?${params}`,
      accessToken,
    ),
    'O Gmail não deu o email',
  );
  const headers = data.payload?.headers ?? [];
  const labels = data.labelIds ?? [];
  return {
    id: data.id,
    threadId: data.threadId,
    from: headerOf(headers, 'From'),
    to: headerOf(headers, 'To'),
    subject: headerOf(headers, 'Subject'),
    snippet: data.snippet ?? '',
    isBulk: isBulkHeaders(headers),
    unread: labels.includes('UNREAD'),
    inInbox: labels.includes('INBOX'),
    labelIds: labels,
    receivedAt: data.internalDate ? new Date(Number(data.internalDate)) : null,
  };
}

/** As etiquetas de uma mensagem e quando chegou (para não a mudar se já está como a regra quer). */
export async function getMessageState(
  accessToken: string,
  id: string,
): Promise<{ labelIds: string[]; receivedAt: Date | null }> {
  const data = await googleJson<{ labelIds?: string[]; internalDate?: string }>(
    await googleFetch(
      `${GMAIL_API_BASE}/messages/${encodeURIComponent(id)}?format=minimal`,
      accessToken,
    ),
    'O Gmail não deu o email',
  );
  return {
    labelIds: data.labelIds ?? [],
    receivedAt: data.internalDate ? new Date(Number(data.internalDate)) : null,
  };
}

interface GmailPart {
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: { attachmentId?: string; size?: number; data?: string };
  parts?: GmailPart[];
}

const decodeBase64Url = (data: string) =>
  Buffer.from(data.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

const encodeBase64Url = (data: Buffer) =>
  data
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** O HTML de um email como texto: sem estilos nem scripts, com as quebras de linha. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6]|table|blockquote)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCharCode(Number(code)),
    )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function walk(part: GmailPart | undefined, visit: (part: GmailPart) => void) {
  if (!part) return;
  visit(part);
  for (const child of part.parts ?? []) walk(child, visit);
}

/** O corpo em texto: o text/plain quando há, senão o HTML convertido. */
function bodyText(payload: GmailPart | undefined): string {
  const plain: string[] = [];
  const html: string[] = [];
  walk(payload, (part) => {
    if (part.filename || !part.body?.data) return;
    const text = decodeBase64Url(part.body.data).toString('utf8');
    if (part.mimeType === 'text/plain') plain.push(text);
    else if (part.mimeType === 'text/html') html.push(text);
  });
  if (plain.length) return plain.join('\n\n').trim();
  return htmlToText(html.join('\n'));
}

export interface FullEmail extends MessageOverview {
  cc: string;
  replyTo: string;
  messageId: string;
  references: string;
  text: string;
  attachments: { filename: string; mimeType: string; size: number }[];
}

/** Um email inteiro: os cabeçalhos, o corpo em texto e os anexos (sem os ler). */
export async function getFullMessage(
  accessToken: string,
  id: string,
): Promise<FullEmail> {
  const data = await googleJson<{
    id: string;
    threadId: string;
    snippet?: string;
    labelIds?: string[];
    internalDate?: string;
    payload?: GmailPart;
  }>(
    await googleFetch(
      `${GMAIL_API_BASE}/messages/${encodeURIComponent(id)}?format=full`,
      accessToken,
    ),
    'O Gmail não deu o email',
  );
  const headers = data.payload?.headers ?? [];
  const labels = data.labelIds ?? [];
  const attachments: FullEmail['attachments'] = [];
  walk(data.payload, (part) => {
    if (!part.filename || !part.body?.attachmentId) return;
    attachments.push({
      filename: part.filename,
      mimeType: part.mimeType ?? 'application/octet-stream',
      size: part.body.size ?? 0,
    });
  });
  return {
    id: data.id,
    threadId: data.threadId,
    from: headerOf(headers, 'From'),
    to: headerOf(headers, 'To'),
    cc: headerOf(headers, 'Cc'),
    replyTo: headerOf(headers, 'Reply-To'),
    subject: headerOf(headers, 'Subject'),
    messageId: headerOf(headers, 'Message-ID'),
    references: headerOf(headers, 'References'),
    snippet: data.snippet ?? '',
    isBulk: isBulkHeaders(headers),
    unread: labels.includes('UNREAD'),
    inInbox: labels.includes('INBOX'),
    labelIds: labels,
    receivedAt: data.internalDate ? new Date(Number(data.internalDate)) : null,
    text: bodyText(data.payload) || data.snippet || '',
    attachments,
  };
}

/** Um cabeçalho com acentos tem de ir codificado (RFC 2047). */
const encodeHeader = (value: string) =>
  /^[\x20-\x7e]*$/.test(value)
    ? value
    : `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;

/** Um cabeçalho numa linha só: uma quebra de linha acrescentava cabeçalhos escondidos (um Bcc). */
const oneLine = (value: string) => value.replace(/[\r\n]+/g, ' ').trim();

const wrap76 = (base64: string) => base64.replace(/.{76}/g, '$&\r\n');

export interface OutgoingEmail {
  to: string;
  cc?: string;
  subject: string;
  text: string;
  inReplyTo?: string;
  references?: string;
}

/** O email em MIME (texto UTF-8), pronto para o `raw` do Gmail. */
export function buildRawEmail(email: OutgoingEmail): string {
  const lines = [
    `To: ${oneLine(email.to)}`,
    ...(email.cc ? [`Cc: ${oneLine(email.cc)}`] : []),
    `Subject: ${encodeHeader(oneLine(email.subject))}`,
    ...(email.inReplyTo ? [`In-Reply-To: ${oneLine(email.inReplyTo)}`] : []),
    ...(email.references ? [`References: ${oneLine(email.references)}`] : []),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(Buffer.from(email.text, 'utf8').toString('base64')),
  ];
  return encodeBase64Url(Buffer.from(lines.join('\r\n'), 'utf8'));
}

export async function sendRawEmail(
  accessToken: string,
  raw: string,
  threadId?: string,
): Promise<{ id: string; threadId: string }> {
  return googleJson(
    await googleFetch(`${GMAIL_API_BASE}/messages/send`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ raw, ...(threadId ? { threadId } : {}) }),
    }),
    'O Gmail não enviou o email',
  );
}

/** Para o lixo (o Gmail guarda-o 30 dias); não é apagar de vez. */
export async function trashMessage(accessToken: string, id: string) {
  await googleJson(
    await googleFetch(
      `${GMAIL_API_BASE}/messages/${encodeURIComponent(id)}/trash`,
      accessToken,
      { method: 'POST' },
    ),
    'O Gmail não pôs o email no lixo',
  );
}

export async function modifyMessage(
  accessToken: string,
  id: string,
  changes: { addLabelIds?: string[]; removeLabelIds?: string[] },
): Promise<void> {
  if (!changes.addLabelIds?.length && !changes.removeLabelIds?.length) return;
  await googleJson(
    await googleFetch(
      `${GMAIL_API_BASE}/messages/${encodeURIComponent(id)}/modify`,
      accessToken,
      { method: 'POST', body: JSON.stringify(changes) },
    ),
    'O Gmail não mudou o email',
  );
}

export interface ThreadMessage {
  id: string;
  labelIds: string[];
}

/** As mensagens de uma conversa, só com as etiquetas de cada uma. */
export async function getThreadMessages(
  accessToken: string,
  threadId: string,
): Promise<ThreadMessage[]> {
  const data = await googleJson<{
    messages?: { id: string; labelIds?: string[] }[];
  }>(
    await googleFetch(
      `${GMAIL_API_BASE}/threads/${encodeURIComponent(threadId)}?format=minimal`,
      accessToken,
    ),
    'O Gmail não deu a conversa',
  );
  return (data.messages ?? []).map((message) => ({
    id: message.id,
    labelIds: message.labelIds ?? [],
  }));
}

export async function modifyThread(
  accessToken: string,
  threadId: string,
  changes: { addLabelIds?: string[]; removeLabelIds?: string[] },
): Promise<void> {
  await googleJson(
    await googleFetch(
      `${GMAIL_API_BASE}/threads/${encodeURIComponent(threadId)}/modify`,
      accessToken,
      { method: 'POST', body: JSON.stringify(changes) },
    ),
    'O Gmail não mudou a conversa',
  );
}

export interface GmailLabel {
  id: string;
  name: string;
  type?: string;
}

export async function listLabels(accessToken: string): Promise<GmailLabel[]> {
  const data = await googleJson<{ labels?: GmailLabel[] }>(
    await googleFetch(`${GMAIL_API_BASE}/labels`, accessToken),
    'O Gmail não listou as etiquetas',
  );
  return data.labels ?? [];
}

/** O Gmail recusa (409) um nome que já existe com outras maiúsculas ou que criou ao criar um filho. */
export class GmailLabelConflictError extends Error {
  constructor(readonly labelName: string) {
    super(`A etiqueta "${labelName}" já existe com um nome equivalente`);
    this.name = 'GmailLabelConflictError';
  }
}

export async function createLabel(
  accessToken: string,
  name: string,
): Promise<GmailLabel> {
  const response = await googleFetch(`${GMAIL_API_BASE}/labels`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      name,
      labelListVisibility: 'labelShow',
      messageListVisibility: 'show',
    }),
  });
  if (response.status === 409) throw new GmailLabelConflictError(name);
  return googleJson(response, `O Gmail não criou a etiqueta "${name}"`);
}

/**
 * As etiquetas pelo nome sem maiúsculas: no Gmail "Bancos" e "bancos" são a mesma, e uma
 * regra escrita com outras maiúsculas encontra a que lá está em vez de tentar criar outra.
 */
export type LabelCache = Map<string, string>;

const labelKey = (name: string) => name.trim().toLowerCase();

export async function loadLabelCache(accessToken: string): Promise<LabelCache> {
  const labels = await listLabels(accessToken);
  return new Map(labels.map((label) => [labelKey(label.name), label.id]));
}

/** O lixo e o spam são etiquetas do sistema: pô-las era apagar. */
const SYSTEM_TRASH_LABELS = new Set(['trash', 'spam']);

/**
 * Os ids das etiquetas de um caminho (`Bancos/Revolut/Saídas`): todas as do percurso
 * (`all_levels`) ou só a última (`last_only`). As que faltam criam-se; um 409 adota a que
 * lá está com um nome equivalente.
 */
export async function resolveLabelIds(
  accessToken: string,
  path: string,
  labelMode: string,
  cache: LabelCache,
): Promise<string[]> {
  const segments = path
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean);
  if (segments.length === 0) return [];
  if (SYSTEM_TRASH_LABELS.has(labelKey(segments[0])))
    throw new Error(
      `"${segments[0]}" é uma etiqueta do sistema (lixo ou spam): não se põe por uma regra nem por um workflow.`,
    );
  const names =
    labelMode === 'last_only'
      ? [segments.join('/')]
      : segments.map((_, index) => segments.slice(0, index + 1).join('/'));
  const ids: string[] = [];
  for (const name of names) {
    let id = cache.get(labelKey(name));
    if (!id) {
      try {
        id = (await createLabel(accessToken, name)).id;
      } catch (error) {
        if (!(error instanceof GmailLabelConflictError)) throw error;
        for (const [key, value] of await loadLabelCache(accessToken))
          cache.set(key, value);
        id = cache.get(labelKey(name));
        if (!id) throw error;
      }
      cache.set(labelKey(name), id);
    }
    ids.push(id);
  }
  return ids;
}

export interface MailboxStats {
  inboxTotal: number;
  inboxUnread: number;
  inboxRead: number;
  mailboxTotal: number;
}

/**
 * Os números da conta pelos contadores que o Gmail já mantém (conversas, como na
 * interface dele): a caixa de entrada e «Todos os emails» (o perfil já deixa o spam e o
 * lixo de fora).
 */
export async function getMailboxStats(
  accessToken: string,
): Promise<MailboxStats> {
  const [inbox, profile] = await Promise.all([
    googleJson<{ threadsTotal?: number; threadsUnread?: number }>(
      await googleFetch(`${GMAIL_API_BASE}/labels/INBOX`, accessToken),
      'O Gmail não deu a caixa de entrada',
    ),
    googleJson<{ threadsTotal?: number }>(
      await googleFetch(`${GMAIL_API_BASE}/profile`, accessToken),
      'O Gmail não deu o perfil',
    ),
  ]);
  const inboxTotal = inbox.threadsTotal ?? 0;
  const inboxUnread = inbox.threadsUnread ?? 0;
  return {
    inboxTotal,
    inboxUnread,
    inboxRead: Math.max(0, inboxTotal - inboxUnread),
    mailboxTotal: profile.threadsTotal ?? 0,
  };
}
