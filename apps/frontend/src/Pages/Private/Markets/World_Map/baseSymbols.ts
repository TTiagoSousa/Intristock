import type { Military_Base_Kind } from '../../../../Hooks/Markets/useMilitaryBases';

// O desenho de cada tipo de base (numa caixa de 24 × 24): um avião, uma âncora, um forte e uma estrela
const GLYPHS: Record<Military_Base_Kind, { d: string; stroke?: boolean }> = {
  air: {
    d: 'M12 2.5c.8 0 1.3.9 1.3 2v5l7.2 4.3v2.1l-7.2-2.2v4.4l2.2 1.7v1.6L12 20.6l-3.5.8v-1.6l2.2-1.7v-4.4l-7.2 2.2v-2.1l7.2-4.3v-5c0-1.1.5-2 1.3-2Z',
  },
  naval: { d: 'M12 21V8M5 12H3a9 9 0 0 0 18 0h-2M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8.5 11h7', stroke: true },
  army: { d: 'M3.5 21V8.5h2.5V5.5h2.5v3h2V5.5h3v3h2V5.5h2.5v3h2.5V21h-6v-4.5a2 2 0 0 0-4 0V21Z' },
  other: { d: 'm12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6l-5.4 2.9 1.2-6-4.5-4.2 6.1-.7Z' },
};

interface Symbol_Colors {
  fill: string;
  glyph: string;
  // A borda: a cor das estrangeiras ou a do fundo
  ring: string;
}

// O símbolo de uma base: uma caixa arredondada na cor do tipo com o desenho dele por cima (32 × 32)
export const symbolMarkup = (kind: Military_Base_Kind, colors: Symbol_Colors) => {
  const glyph = GLYPHS[kind];
  const paint = glyph.stroke
    ? `fill="none" stroke="${colors.glyph}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`
    : `fill="${colors.glyph}"`;
  return (
    `<rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="${colors.fill}" stroke="${colors.ring}" stroke-width="2.5"/>` +
    `<path transform="translate(6.5 6.5) scale(0.79)" d="${glyph.d}" ${paint}/>`
  );
};

/** A imagem do símbolo para o IconLayer do deck.gl (um SVG em data URL, com as cores já lidas dos tokens). */
export const baseSymbolUrl = (kind: Military_Base_Kind, colors: Symbol_Colors) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 32 32">${symbolMarkup(kind, colors)}</svg>`,
  )}`;
