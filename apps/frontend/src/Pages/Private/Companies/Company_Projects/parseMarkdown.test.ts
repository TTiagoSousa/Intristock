import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from './parseMarkdown';

describe('parseInline', () => {
  it('negrito, itálico, código e links', () => {
    expect(parseInline('a **b** *c* `d` [e](https://x.pt)')).toEqual([
      { type: 'text', text: 'a ' },
      { type: 'bold', text: 'b' },
      { type: 'text', text: ' ' },
      { type: 'italic', text: 'c' },
      { type: 'text', text: ' ' },
      { type: 'code', text: 'd' },
      { type: 'text', text: ' ' },
      { type: 'link', text: 'e', href: 'https://x.pt' },
    ]);
  });

  it('um link que não abre uma página fica texto', () => {
    expect(parseInline('[x](javascript:alert(1))')[0].type).toBe('text');
  });

  it('os endereços soltos viram links', () => {
    expect(parseInline('ver https://a.pt/b')).toEqual([
      { type: 'text', text: 'ver ' },
      { type: 'link', text: 'https://a.pt/b', href: 'https://a.pt/b' },
    ]);
  });
});

describe('parseMarkdown', () => {
  it('títulos, parágrafos e listas', () => {
    const blocks = parseMarkdown('# Título\n\nlinha um\nlinha dois\n\n- a\n- b\n1. c');
    expect(blocks.map((block) => block.type)).toEqual(['heading', 'paragraph', 'list', 'list']);
    expect(blocks[1]).toEqual({ type: 'paragraph', content: [{ type: 'text', text: 'linha um linha dois' }] });
    expect(blocks[2]).toMatchObject({ type: 'list', ordered: false });
  });

  it('o código fica como está', () => {
    expect(parseMarkdown('```\n<b>**x**</b>\n```')).toEqual([{ type: 'code', text: '<b>**x**</b>' }]);
  });

  it('citações e linhas', () => {
    expect(parseMarkdown('> a\n> b\n\n---')).toEqual([
      { type: 'quote', content: [{ type: 'text', text: 'a b' }] },
      { type: 'rule' },
    ]);
  });
});
