import { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface Factsheet_Help_Props {
  // O que se explica (lido pelos leitores de ecrã e mostrado ao passar o rato)
  text: string;
}

// Distância entre o "?" e o balão, e a margem mínima até à borda da janela
const GAP = 6;
const EDGE = 8;

// Um "?" ao lado de um título: a explicação aparece por cima ao passar o rato ou ao chegar lá
// com o teclado. O balão vai num portal no body, com posição fixa: dentro do cartão ficava
// cortado pelo overflow dele e por baixo do que vinha a seguir. Sem espaço por cima, abre por baixo.
const Factsheet_Help = ({ text }: Factsheet_Help_Props) => {
  const anchor = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!open || !anchor.current || !tip.current) return;
    const place = () => {
      if (!anchor.current || !tip.current) return;
      const a = anchor.current.getBoundingClientRect();
      const b = tip.current.getBoundingClientRect();
      const above = a.top - GAP - b.height;
      const top = above >= EDGE ? above : a.bottom + GAP;
      const centered = a.left + a.width / 2 - b.width / 2;
      const left = Math.min(Math.max(centered, EDGE), window.innerWidth - b.width - EDGE);
      setPosition({ top, left });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  const show = () => setOpen(true);
  const hide = () => {
    setOpen(false);
    setPosition(null);
  };

  return (
    <span
      ref={anchor}
      className="Factsheet_Help"
      tabIndex={0}
      aria-label={text}
      aria-describedby={open ? id : undefined}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      ?
      {open &&
        createPortal(
          <span
            ref={tip}
            id={id}
            className={`Factsheet_Help_Tip${position ? ' Open' : ''}`}
            role="tooltip"
            style={position ? { top: position.top, left: position.left } : undefined}
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  );
};

export default Factsheet_Help;
