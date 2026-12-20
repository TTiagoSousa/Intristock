interface Pulse_Props {
  color?: string;
}

// Uma linha de pulso, para o que corre ao vivo
const Pulse = ({ color = 'currentColor' }: Pulse_Props) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    width="100%"
    height="100%"
    stroke={color}
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3.5 12h4l2.5-6 4 12 2.5-6h4" />
  </svg>
);

export default Pulse;
