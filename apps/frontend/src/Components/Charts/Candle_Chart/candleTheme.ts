import type { Theme } from 'openchartscandle/candlestick';

/** Lê os tokens `--trading-chart-*` de um elemento (o tema do gráfico de velas segue o da app). */
export const tokenReader = (element: HTMLElement) => {
  const style = getComputedStyle(element);
  return (name: string) => style.getPropertyValue(`--trading-chart-${name}`).trim();
};

/** O tema do gráfico de velas a partir dos tokens: o fundo, a grelha, as velas, a mira e a letra da app. */
export const readTheme = (element: HTMLElement): Partial<Theme> => {
  const token = tokenReader(element);
  const up = token('up');
  const down = token('down');
  return {
    bg: token('background'),
    appBg: token('app-background'),
    grid: token('grid'),
    border: token('border'),
    text: token('text'),
    textStrong: token('text-strong'),
    muted: token('muted'),
    up,
    down,
    wickUp: up,
    wickDown: down,
    borderUp: up,
    borderDown: down,
    candleBorder: false,
    line: token('accent'),
    accent: token('accent'),
    crosshair: token('crosshair'),
    crosshairLabel: token('crosshair-label'),
    selection: token('selection'),
    handleFill: token('background'),
    font: getComputedStyle(document.body).fontFamily,
  };
};
