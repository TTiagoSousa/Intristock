import { buildGmailQuery } from '../../clients/gmailClient';
import { inboxRetentionQuery } from './inboxRetentionQuery';
import { ruleHasAction } from './ruleHasAction';
import { assertSafePatterns, isSafePattern } from './assertSafePatterns';
import { onlyYoursLeft } from './archiveLeftoverThreads';
import { fromMatchesExactly, matchesPrecisely } from './filterPreciseMatches';
import { pendingChanges } from './runEmailRules';
import { ruleAutoName } from './ruleAutoName';

const base = {
  conditionLogic: 'all',
  fromContains: [] as string[],
  subjectContains: [] as string[],
  keywords: [] as string[],
  excludeKeywords: [] as string[],
  matchType: 'contains',
  hasAttachment: null as boolean | null,
};

describe('buildGmailQuery', () => {
  it('junta o remetente, o assunto e as palavras', () => {
    expect(
      buildGmailQuery(
        {
          ...base,
          fromContains: ['a@x.pt', 'b@y.pt'],
          subjectContains: ['fatura mensal'],
          keywords: ['pagar agora'],
          excludeKeywords: ['spam'],
          hasAttachment: true,
        },
        'inbox',
      ),
    ).toBe(
      '(from:a@x.pt OR from:b@y.pt) subject:"fatura mensal" (pagar agora) -spam has:attachment in:inbox',
    );
  });

  it('com «qualquer uma» junta com OR; com regex tira o remetente e o assunto', () => {
    expect(
      buildGmailQuery(
        {
          ...base,
          conditionLogic: 'any',
          fromContains: ['a'],
          keywords: ['b'],
        },
        'all',
      ),
    ).toBe('(from:a OR b)');
    expect(
      buildGmailQuery(
        { ...base, matchType: 'regex', fromContains: ['.*@x'] },
        'all',
      ),
    ).toBe('');
  });
});

describe('inboxRetentionQuery', () => {
  const now = new Date('2026-12-30T12:00:00Z');
  it('minutos com before:, dias com older_than:', () => {
    expect(
      inboxRetentionQuery(
        {
          removeFromInboxAfterDays: 3,
          removeFromInboxAfterMinutes: 60,
          removeOnlyIfRead: true,
        },
        now,
      ),
    ).toBe(`in:inbox before:${now.getTime() / 1000 - 3600} is:read`);
    expect(
      inboxRetentionQuery(
        {
          removeFromInboxAfterDays: 3,
          removeFromInboxAfterMinutes: null,
          removeOnlyIfRead: false,
        },
        now,
      ),
    ).toBe('in:inbox older_than:3d');
  });
});

describe('regras', () => {
  it('ruleHasAction vê as etiquetas e as marcas', () => {
    expect(ruleHasAction({})).toBe(false);
    expect(ruleHasAction({ labelPaths: [{ path: '  ' }] })).toBe(false);
    expect(ruleHasAction({ labelPaths: [{ path: 'Bancos' }] })).toBe(true);
    expect(ruleHasAction({ stopProcessing: true })).toBe(true);
  });

  it('recusa as regex que encravam', () => {
    expect(isSafePattern('(a+)+')).toBe(false);
    expect(isSafePattern('(a|aa)*')).toBe(false);
    expect(isSafePattern('fatura-\\d+')).toBe(true);
    expect(() =>
      assertSafePatterns({ matchType: 'regex', fromContains: ['(a+)+'] }),
    ).toThrow();
    expect(() =>
      assertSafePatterns({ matchType: 'contains', fromContains: ['(a+)+'] }),
    ).not.toThrow();
  });

  it('o nome sai do caminho ou da condição', () => {
    expect(ruleAutoName({ labelPaths: [{ path: 'Bancos/Revolut' }] })).toBe(
      'Bancos/Revolut',
    );
    expect(ruleAutoName({ fromContains: ['x@y.pt'] })).toBe('De x@y.pt');
    expect(ruleAutoName({ mailKind: 'bulk' })).toBe('Publicidade');
  });

  it('o exato aceita o endereço ou o nome', () => {
    expect(fromMatchesExactly('a@x.pt', '"Ana" <A@x.pt>')).toBe(true);
    expect(fromMatchesExactly('ana', '"Ana" <a@x.pt>')).toBe(true);
    expect(fromMatchesExactly('x.pt', '"Ana" <a@x.pt>')).toBe(false);
  });

  it('o tipo de envio e a regex filtram email a email', () => {
    const rule = {
      matchType: 'regex',
      mailKind: 'bulk',
      conditionLogic: 'all',
      fromContains: ['@loja\\.pt$'],
      subjectContains: [],
    };
    expect(
      matchesPrecisely(rule, {
        from: 'promo@loja.pt',
        subject: '',
        isBulk: true,
      }),
    ).toBe(true);
    expect(
      matchesPrecisely(rule, {
        from: 'promo@loja.pt',
        subject: '',
        isBulk: false,
      }),
    ).toBe(false);
  });
});

describe('pendingChanges', () => {
  const rule = {
    starredExpiresAfterDays: 7,
    importantExpiresAfterDays: null,
    importantExpiresOnStar: true,
  };
  it('só o que falta, sem a estrela num email que já passou o prazo', () => {
    const now = Date.parse('2026-12-30T00:00:00Z');
    const old = new Date(now - 10 * 86_400_000);
    expect(
      pendingChanges(
        rule,
        ['UNREAD'],
        old,
        ['STARRED', 'Label_1'],
        ['UNREAD'],
        now,
      ),
    ).toEqual({ addLabelIds: ['Label_1'], removeLabelIds: ['UNREAD'] });
    expect(
      pendingChanges(
        rule,
        [],
        new Date(now),
        ['STARRED', 'IMPORTANT'],
        [],
        now,
      ),
    ).toEqual({ addLabelIds: ['STARRED'], removeLabelIds: [] });
  });
});

describe('onlyYoursLeft', () => {
  it('a conversa sai quando só lá ficam mensagens tuas', () => {
    const messages = [
      { id: '1', labelIds: ['INBOX'] },
      { id: '2', labelIds: ['INBOX', 'SENT'] },
    ];
    expect(onlyYoursLeft(messages, new Set(['1']))).toBe(true);
    expect(onlyYoursLeft(messages, new Set())).toBe(false);
  });
});
