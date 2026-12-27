// Um Markdown pequeno para as descrições e os comentários: títulos, parágrafos, listas,
// citações, código e, dentro do texto, negrito, itálico, código e links. Sai em blocos
// que o React desenha (nada de HTML cru: o que se escreve nunca vira uma tag).

export type Md_Inline =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string };

export type Md_Block =
  | { type: 'heading'; level: 1 | 2 | 3; content: Md_Inline[] }
  | { type: 'paragraph'; content: Md_Inline[] }
  | { type: 'list'; ordered: boolean; items: Md_Inline[][] }
  | { type: 'quote'; content: Md_Inline[] }
  | { type: 'code'; text: string }
  | { type: 'rule' };

const INLINE = /(\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*([^*]+)\*|_([^_]+)_|(https?:\/\/[^\s<]+))/g;

// Só os links que abrem uma página (nada de `javascript:`)
const safeHref = (href: string) => (/^(https?:\/\/|mailto:)/i.test(href) ? href : null);

export const parseInline = (text: string): Md_Inline[] => {
  const out: Md_Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) out.push({ type: 'text', text: text.slice(last, index) });
    if (match[2] !== undefined) out.push({ type: 'bold', text: match[2] });
    else if (match[3] !== undefined) out.push({ type: 'code', text: match[3] });
    else if (match[4] !== undefined) {
      const href = safeHref(match[5]);
      out.push(href ? { type: 'link', text: match[4], href } : { type: 'text', text: match[0] });
    } else if (match[6] !== undefined) out.push({ type: 'italic', text: match[6] });
    else if (match[7] !== undefined) out.push({ type: 'italic', text: match[7] });
    else if (match[8] !== undefined) out.push({ type: 'link', text: match[8], href: match[8] });
    last = index + match[0].length;
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
  return out;
};

const LIST_ITEM = /^\s*([-*+]|\d+[.)])\s+(.*)$/;

export const parseMarkdown = (source: string): Md_Block[] => {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Md_Block[] = [];
  let paragraph: string[] = [];

  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', content: parseInline(paragraph.join(' ')) });
    paragraph = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      flush();
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith('```'); i++) code.push(lines[i]);
      blocks.push({ type: 'code', text: code.join('\n') });
      continue;
    }
    if (!trimmed) {
      flush();
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (heading) {
      flush();
      blocks.push({ type: 'heading', level: heading[1].length as 1 | 2 | 3, content: parseInline(heading[2]) });
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      flush();
      blocks.push({ type: 'rule' });
      continue;
    }
    if (trimmed.startsWith('>')) {
      flush();
      const quote: string[] = [];
      for (; i < lines.length && lines[i].trim().startsWith('>'); i++) quote.push(lines[i].trim().replace(/^>\s?/, ''));
      i--;
      blocks.push({ type: 'quote', content: parseInline(quote.join(' ')) });
      continue;
    }
    const item = LIST_ITEM.exec(line);
    if (item) {
      flush();
      const ordered = /\d/.test(item[1]);
      const items: Md_Inline[][] = [];
      for (; i < lines.length; i++) {
        const next = LIST_ITEM.exec(lines[i]);
        if (!next || /\d/.test(next[1]) !== ordered) break;
        items.push(parseInline(next[2]));
      }
      i--;
      blocks.push({ type: 'list', ordered, items });
      continue;
    }
    paragraph.push(trimmed);
  }
  flush();
  return blocks;
};
