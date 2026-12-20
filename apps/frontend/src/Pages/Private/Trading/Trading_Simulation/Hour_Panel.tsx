import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { createBarChart } from 'openchartscandle/bar';
import type { BarOptions, BarTheme } from 'openchartscandle/bar';
import 'openchartscandle/style.css';
import { useTheme } from '../../../../Contexts/ThemeContext';
import Factsheet_Help from './Factsheet_Help';
import { resolveColor } from './factsheetFormat';
import { seriesOf } from './hourTabFormat';

// O que os separadores dos Horários partilham: o gráfico de barras, o cabeçalho de cada painel,
// o cartão vazio, os formatos e as cores das entradas.

export type Hour_Token = (key: string) => string;
export type Hour_Build = (token: Hour_Token) => BarOptions;

// Um gráfico de barras da biblioteca, refeito quando muda o tema (as cores vêm dos tokens
// `--<prefix>-*`)
export const Hour_Chart = ({
  build,
  prefix = 'run-hours',
  className = 'Hour_Tab_Chart',
}: {
  build: Hour_Build;
  prefix?: string;
  className?: string;
}) => {
  const { theme } = useTheme();
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(build);
  useEffect(() => {
    latest.current = build;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let chart: ReturnType<typeof createBarChart> | null = null;
    // Na frame seguinte: o data-theme do <html> muda depois deste efeito
    const frame = requestAnimationFrame(() => {
      const token: Hour_Token = (key) => resolveColor(element, `var(--${prefix}-${key})`);
      const look: Partial<BarTheme> = {
        background: 'transparent',
        text: token('text'),
        muted: token('muted'),
        grid: token('grid'),
        axis: token('axis'),
        hover: token('hover'),
        tooltipBg: token('tooltip-background'),
        tooltipText: token('tooltip-text'),
        tooltipBorder: token('tooltip-border'),
        font: getComputedStyle(document.body).fontFamily,
      };
      chart = createBarChart(element, {
        categoryGap: 0.3,
        radius: 2,
        padding: 4,
        legend: { show: false },
        ...latest.current(token),
        theme: look,
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      chart?.destroy();
    };
  }, [theme, prefix]);

  return <div className={className} ref={ref} />;
};

// O cabeçalho de cada painel: o título com o "?" e a nota por baixo
export const Panel_Head = ({ title, note, help }: { title: string; note?: string; help: string }) => (
  <div className="Factsheet_Panel_Header">
    <div className="Overview_Section_Heading">
      <h3 className="Factsheet_Panel_Title Overview_Section_Title">
        {title}
        <Factsheet_Help text={help} />
      </h3>
      {note && <p className="Factsheet_Panel_Note Overview_Section_Note">{note}</p>}
    </div>
  </div>
);

// Um painel: o cabeçalho e o conteúdo; `wide` ocupa a linha toda da grelha
export const Hour_Panel = ({
  title,
  note,
  help,
  wide,
  children,
}: {
  title: string;
  note?: string;
  help: string;
  wide?: boolean;
  children: ReactNode;
}) => (
  <section className={`Factsheet_Panel Overview_Section${wide ? ' Hour_Tab_Wide' : ''}`}>
    <Panel_Head title={title} note={note} help={help} />
    {children}
  </section>
);

// O cartão de uma simulação de antes (sem o bloco) ou sem trades fechados
export const Hour_Notice = ({ text }: { text: string }) => (
  <div className="Page_Card">
    <div className="Card_Body">
      <span className="Simulator_Hint">{text}</span>
    </div>
  </div>
);

// O ponto da cor de uma entrada e o nome
export const Entry_Tag = ({ index, name }: { index: number; name: string }) => (
  <span className="Hour_Entry_Top">
    <span className={`Hour_Entry_Dot Series_${seriesOf(index)}`} aria-hidden />
    {name}
  </span>
);
