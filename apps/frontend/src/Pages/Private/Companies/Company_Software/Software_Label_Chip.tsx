import type { Software_Label } from '../../../../Hooks/Companies/useSoftware';

/** Uma etiqueta do software, na cor dela (os tokens `software-label-N`). */
const Software_Label_Chip = ({ label }: { label: Pick<Software_Label, 'name' | 'color'> }) => (
  <span className={`Software_Label Software_Tone_${label.color}`}>{label.name}</span>
);

export default Software_Label_Chip;
