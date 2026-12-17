import type { Military_Base_Kind } from '../../../../Hooks/Markets/useMilitaryBases';
import { symbolMarkup } from './baseSymbols';

/** O mesmo símbolo no ecrã (Camadas e painel), com as cores pelos tokens `world-map-base-*`. */
const Base_Symbol = ({
  kind,
  foreign = false,
  size = 16,
}: {
  kind: Military_Base_Kind;
  foreign?: boolean;
  size?: number;
}) => (
  <svg
    className="World_Map_Base_Symbol"
    width={size}
    height={size}
    viewBox="0 0 32 32"
    aria-hidden="true"
    dangerouslySetInnerHTML={{
      __html: symbolMarkup(kind, {
        fill: `var(--world-map-base-${kind})`,
        glyph: 'var(--world-map-base-glyph)',
        ring: foreign ? 'var(--world-map-base-foreign)' : `var(--world-map-base-${kind})`,
      }),
    }}
  />
);

export default Base_Symbol;
