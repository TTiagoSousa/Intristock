import { Logger } from '@nestjs/common';
import { mapWithLimit } from 'src/common/concurrency/mapWithLimit';
import {
  buildGmailQuery,
  getMessageState,
  listMessageRefs,
  loadLabelCache,
  MessageRef,
  modifyMessage,
  resolveLabelIds,
  RunScope,
} from '../../clients/gmailClient';
import { EmailRuleWithPaths } from '../../repositories/google-repository';
import { filterPreciseMatches, needsHeaders } from './filterPreciseMatches';
import { inboxRetentionQuery } from './inboxRetentionQuery';
import {
  archiveLeftoverThreads,
  listOwnInboxThreads,
} from './archiveLeftoverThreads';
import { ruleHasAction } from './ruleHasAction';

const logger = new Logger('EmailRules');

/** Quantos emails uma regra muda numa volta (os outros ficam para a seguinte). */
const MAX_MESSAGES_PER_RULE = 200;
/** Com filtro email a email lê-se mais, para os que não batem não taparem os que batem. */
const MAX_CANDIDATES_PRECISE = 500;
const STATE_CONCURRENCY = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface RuleRunResult {
  ruleId: string;
  ruleName: string;
  matched: number;
  modified: number;
  error?: string;
}

export interface RunEmailRulesResult {
  scope: RunScope;
  rulesEvaluated: number;
  messagesMatched: number;
  messagesModified: number;
  truncated: boolean;
  perRule: RuleRunResult[];
}

async function findRuleMatches(
  rule: EmailRuleWithPaths,
  accessToken: string,
  query: string,
): Promise<{ refs: MessageRef[]; truncated: boolean }> {
  const cap = needsHeaders(rule)
    ? MAX_CANDIDATES_PRECISE
    : MAX_MESSAGES_PER_RULE;
  const candidates = await listMessageRefs(accessToken, query, cap);
  const matched = new Set(
    await filterPreciseMatches(
      rule,
      accessToken,
      candidates.map((candidate) => candidate.id),
    ),
  );
  return {
    refs: candidates
      .filter((candidate) => matched.has(candidate.id))
      .slice(0, MAX_MESSAGES_PER_RULE),
    truncated: candidates.length >= cap || matched.size > MAX_MESSAGES_PER_RULE,
  };
}

/** Os emails (de entre estes) que uma regra anterior com «parar aqui» apanha. */
async function stoppedByEarlierRules(
  accessToken: string,
  stopRules: EmailRuleWithPaths[],
  extraQuery: string,
  ids: string[],
): Promise<Set<string>> {
  const stopped = new Set<string>();
  for (const stopRule of stopRules) {
    const pending = new Set(ids.filter((id) => !stopped.has(id)));
    if (!pending.size) break;
    const refs = await listMessageRefs(
      accessToken,
      `${buildGmailQuery(stopRule, 'all')} ${extraQuery}`.trim(),
      MAX_CANDIDATES_PRECISE,
    );
    const inBoth = refs.map((ref) => ref.id).filter((id) => pending.has(id));
    for (const id of await filterPreciseMatches(stopRule, accessToken, inBoth))
      stopped.add(id);
  }
  return stopped;
}

interface SweepContext {
  halted: Set<string>;
  stopRules: EmailRuleWithPaths[];
}

/**
 * As ações de manutenção (arquivar ao fim de X, expirar a estrela ou o importante): veem o
 * Gmail a cada volta em vez de guardar estado — cada email que ainda cumpre a condição é
 * apanhado na volta seguinte.
 */
async function sweepRemoveLabel(
  accessToken: string,
  rule: EmailRuleWithPaths,
  extraQuery: string,
  labelsToRemove: string[],
  context: SweepContext,
  ownInboxThreads?: Set<string>,
): Promise<number> {
  const query = `${buildGmailQuery(rule, 'all')} ${extraQuery}`.trim();
  const { refs: found } = await findRuleMatches(rule, accessToken, query);
  const stopped = await stoppedByEarlierRules(
    accessToken,
    context.stopRules,
    extraQuery,
    found.map((ref) => ref.id).filter((id) => !context.halted.has(id)),
  );
  const candidates = found.filter(
    (ref) => !context.halted.has(ref.id) && !stopped.has(ref.id),
  );
  for (const candidate of candidates)
    await modifyMessage(accessToken, candidate.id, {
      removeLabelIds: labelsToRemove,
    });

  // A conversa fica na caixa enquanto uma mensagem dela lá estiver: as tuas respostas
  // deixavam lá a conversa que a regra arquivou
  if (labelsToRemove.includes('INBOX') && ownInboxThreads?.size) {
    const archived = new Set(candidates.map((candidate) => candidate.id));
    const threadIds = candidates.map((candidate) => candidate.threadId);
    const archivedQuery =
      `${buildGmailQuery(rule, 'all')} ${extraQuery.replace('in:inbox', '-in:inbox')}`.trim();
    const stuck = (
      await listMessageRefs(accessToken, archivedQuery, MAX_MESSAGES_PER_RULE)
    ).filter((ref) => ownInboxThreads.has(ref.threadId));
    const stuckIds = new Set(
      await filterPreciseMatches(
        rule,
        accessToken,
        stuck.map((ref) => ref.id),
      ),
    );
    for (const ref of stuck) {
      if (!stuckIds.has(ref.id)) continue;
      archived.add(ref.id);
      threadIds.push(ref.threadId);
    }
    const released = await archiveLeftoverThreads(
      accessToken,
      threadIds,
      archived,
      labelsToRemove,
    );
    for (const threadId of released) ownInboxThreads.delete(threadId);
  }
  return candidates.length;
}

/** O que falta mudar num email para ficar como a regra quer (nada, se já está). */
export function pendingChanges(
  rule: Pick<
    EmailRuleWithPaths,
    | 'starredExpiresAfterDays'
    | 'importantExpiresAfterDays'
    | 'importantExpiresOnStar'
  >,
  labelIds: string[],
  receivedAt: Date | null,
  addLabelIds: string[],
  removeLabelIds: string[],
  now = Date.now(),
) {
  const has = new Set(labelIds);
  const ageDays = receivedAt ? (now - receivedAt.getTime()) / DAY_MS : 0;
  // A expiração conta da data do email: pôr a estrela num que já passou o prazo era
  // tirá-la logo a seguir
  const skip = new Set<string>();
  if (
    rule.starredExpiresAfterDays != null &&
    ageDays >= rule.starredExpiresAfterDays
  )
    skip.add('STARRED');
  if (
    (rule.importantExpiresAfterDays != null &&
      ageDays >= rule.importantExpiresAfterDays) ||
    (rule.importantExpiresOnStar &&
      (has.has('STARRED') ||
        (addLabelIds.includes('STARRED') && !skip.has('STARRED'))))
  )
    skip.add('IMPORTANT');
  return {
    addLabelIds: [...new Set(addLabelIds)].filter(
      (id) => !has.has(id) && !skip.has(id),
    ),
    removeLabelIds: removeLabelIds.filter((id) => has.has(id)),
  };
}

/**
 * Uma volta das regras de uma conta, pela ordem delas: cada regra procura os emails, põe
 * as etiquetas e as marcas, e faz a manutenção (arquivar, expirar). «Parar aqui» deixa os
 * emails dela de fora das seguintes. Uma regra que falha não impede as outras.
 */
export async function runEmailRules(
  accessToken: string,
  rules: EmailRuleWithPaths[],
  scope: RunScope,
  label: string,
  signal?: AbortSignal,
): Promise<RunEmailRulesResult> {
  signal?.throwIfAborted();
  const activeRules = rules.filter(
    (rule) => rule.isActive && ruleHasAction(rule),
  );
  const labelCache = await loadLabelCache(accessToken);
  const halted = new Set<string>();
  const stopRules: EmailRuleWithPaths[] = [];
  const ownInboxThreads = activeRules.some((rule) => rule.removeFromInbox)
    ? await listOwnInboxThreads(accessToken)
    : new Set<string>();

  let messagesMatched = 0;
  let messagesModified = 0;
  let truncated = false;
  const perRule: RuleRunResult[] = [];

  for (const rule of activeRules) {
    signal?.throwIfAborted();
    let matched = 0;
    let modified = 0;
    try {
      const found = await findRuleMatches(
        rule,
        accessToken,
        buildGmailQuery(rule, scope),
      );
      if (found.truncated) truncated = true;
      const ids = found.refs
        .map((ref) => ref.id)
        .filter((id) => !halted.has(id));

      const addLabelIds: string[] = [];
      const removeLabelIds: string[] = [];
      if (rule.markAsRead) removeLabelIds.push('UNREAD');
      if (rule.markAsImportant) addLabelIds.push('IMPORTANT');
      if (rule.markAsStarred) addLabelIds.push('STARRED');
      if (ids.length > 0)
        for (const entry of rule.labelPaths)
          addLabelIds.push(
            ...(await resolveLabelIds(
              accessToken,
              entry.path,
              entry.labelMode,
              labelCache,
            )),
          );

      const states =
        addLabelIds.length || removeLabelIds.length
          ? await mapWithLimit(ids, STATE_CONCURRENCY, (id) =>
              getMessageState(accessToken, id),
            )
          : [];
      for (const [index, id] of ids.entries()) {
        if (signal?.aborted) break;
        matched += 1;
        const state = states[index];
        const changes = state
          ? pendingChanges(
              rule,
              state.labelIds,
              state.receivedAt,
              addLabelIds,
              removeLabelIds,
            )
          : { addLabelIds: [], removeLabelIds: [] };
        if (changes.addLabelIds.length || changes.removeLabelIds.length) {
          await modifyMessage(accessToken, id, changes);
          modified += 1;
        }
        if (rule.stopProcessing) halted.add(id);
      }

      const sweep = { halted, stopRules: [...stopRules] };
      if (rule.removeFromInbox)
        modified += await sweepRemoveLabel(
          accessToken,
          rule,
          inboxRetentionQuery(rule),
          rule.markAsReadOnRemove ? ['INBOX', 'UNREAD'] : ['INBOX'],
          sweep,
          ownInboxThreads,
        );
      if (rule.starredExpiresAfterDays != null)
        modified += await sweepRemoveLabel(
          accessToken,
          rule,
          `is:starred older_than:${rule.starredExpiresAfterDays}d`,
          ['STARRED'],
          sweep,
        );
      if (rule.importantExpiresAfterDays != null)
        modified += await sweepRemoveLabel(
          accessToken,
          rule,
          `is:important older_than:${rule.importantExpiresAfterDays}d`,
          ['IMPORTANT'],
          sweep,
        );
      if (rule.importantExpiresOnStar)
        modified += await sweepRemoveLabel(
          accessToken,
          rule,
          'is:important is:starred',
          ['IMPORTANT'],
          sweep,
        );
      perRule.push({ ruleId: rule.id, ruleName: rule.name, matched, modified });
    } catch (error) {
      const message = (error as Error).message;
      logger.warn(`Regra «${rule.name}» (${label}) falhou: ${message}`);
      perRule.push({
        ruleId: rule.id,
        ruleName: rule.name,
        matched,
        modified,
        error: message,
      });
    }
    messagesMatched += matched;
    messagesModified += modified;
    if (rule.stopProcessing) stopRules.push(rule);
  }

  logger.log(
    `Regras de ${label} (${scope}): ${activeRules.length} regras, ${messagesMatched} emails apanhados, ${messagesModified} alterados${truncated ? ' (limite atingido)' : ''}`,
  );
  return {
    scope,
    rulesEvaluated: activeRules.length,
    messagesMatched,
    messagesModified,
    truncated,
    perRule,
  };
}
