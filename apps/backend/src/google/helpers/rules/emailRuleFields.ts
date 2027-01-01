import { BadRequestException } from '@nestjs/common';
import {
  EmailRuleFields,
  LabelPathInput,
} from '../../repositories/google-repository';
import { CreateEmailRuleDto } from '../../dto/email-rule.dto';
import { assertSafePatterns } from './assertSafePatterns';
import { ruleAutoName } from './ruleAutoName';
import { ruleHasAction } from './ruleHasAction';

const clean = (values?: string[]) =>
  (values ?? []).map((value) => value.trim()).filter(Boolean);

/**
 * Os campos de uma regra a gravar, a partir do formulário: os textos limpos, o arquivar ao
 * fim de minutos ganha aos dias, o nome em branco faz-se do caminho ou da condição.
 * Recusa uma regra sem condição nenhuma, sem ação, ou com uma regex perigosa.
 */
export function emailRuleFields(dto: CreateEmailRuleDto): {
  fields: EmailRuleFields;
  labelPaths: LabelPathInput[];
} {
  const labelPaths = (dto.labelPaths ?? [])
    .map((entry) => ({
      path: entry.path
        .split('/')
        .map((segment) => segment.trim())
        .filter(Boolean)
        .join('/'),
      labelMode: entry.labelMode ?? 'all_levels',
    }))
    .filter((entry) => entry.path);
  const removeFromInbox = dto.removeFromInbox ?? false;
  const minutes = removeFromInbox
    ? (dto.removeFromInboxAfterMinutes ?? null)
    : null;
  const fields: EmailRuleFields = {
    name: '',
    isActive: dto.isActive ?? true,
    conditionLogic: dto.conditionLogic ?? 'all',
    fromContains: clean(dto.fromContains),
    subjectContains: clean(dto.subjectContains),
    keywords: clean(dto.keywords),
    excludeKeywords: clean(dto.excludeKeywords),
    matchType: dto.matchType ?? 'contains',
    mailKind: dto.mailKind ?? 'any',
    hasAttachment: dto.hasAttachment ?? null,
    markAsRead: dto.markAsRead ?? false,
    markAsImportant: dto.markAsImportant ?? false,
    markAsStarred: dto.markAsStarred ?? false,
    stopProcessing: dto.stopProcessing ?? false,
    removeFromInbox,
    removeFromInboxAfterMinutes: minutes,
    removeFromInboxAfterDays:
      removeFromInbox && minutes == null
        ? (dto.removeFromInboxAfterDays ?? null)
        : null,
    removeOnlyIfRead: removeFromInbox ? (dto.removeOnlyIfRead ?? false) : false,
    markAsReadOnRemove: removeFromInbox
      ? (dto.markAsReadOnRemove ?? false)
      : false,
    starredExpiresAfterDays: dto.starredExpiresAfterDays ?? null,
    importantExpiresAfterDays: dto.importantExpiresAfterDays ?? null,
    importantExpiresOnStar: dto.importantExpiresOnStar ?? false,
  };
  fields.name = dto.name?.trim() || ruleAutoName({ ...fields, labelPaths });

  const hasCondition =
    fields.fromContains.length > 0 ||
    fields.subjectContains.length > 0 ||
    fields.keywords.length > 0 ||
    fields.excludeKeywords.length > 0 ||
    fields.hasAttachment != null ||
    fields.mailKind !== 'any';
  if (!hasCondition)
    throw new BadRequestException(
      'A regra precisa de pelo menos uma condição (remetente, assunto, palavras, anexo ou tipo de envio)',
    );
  if (!ruleHasAction({ ...fields, labelPaths }))
    throw new BadRequestException(
      'A regra não faz nada: escolhe uma etiqueta, uma marca ou o arquivar',
    );
  assertSafePatterns(fields);
  return { fields, labelPaths };
}
