import {
  buildGmailQuery,
  getMessageOverview,
  listMessageRefs,
} from '../../clients/gmailClient';
import { filterPreciseMatches, PreciseRule } from './filterPreciseMatches';
import { RuleQueryFields } from '../../clients/gmailClient';

const PREVIEW_QUERY = 'newer_than:90d -in:sent';
const PREVIEW_CAP = 100;
const PREVIEW_SAMPLES = 3;

/**
 * O «Testar» do formulário: quantos emails dos últimos 90 dias a regra apanharia (até 100)
 * e três exemplos. Não muda nada no Gmail.
 */
export async function previewEmailRule(
  accessToken: string,
  rule: RuleQueryFields & PreciseRule,
) {
  const query = `${buildGmailQuery(rule, 'all')} ${PREVIEW_QUERY}`.trim();
  const candidates = await listMessageRefs(accessToken, query, PREVIEW_CAP);
  const ids = await filterPreciseMatches(
    rule,
    accessToken,
    candidates.map((candidate) => candidate.id),
  );
  const samples = await Promise.all(
    ids.slice(0, PREVIEW_SAMPLES).map(async (id) => {
      const message = await getMessageOverview(accessToken, id);
      return {
        id: message.id,
        from: message.from,
        subject: message.subject,
        receivedAt: message.receivedAt,
        isBulk: message.isBulk,
      };
    }),
  );
  return {
    query,
    count: ids.length,
    capped: candidates.length >= PREVIEW_CAP,
    samples,
  };
}
