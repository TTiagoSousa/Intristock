interface Code_Props {
  color?: string;
}

// Os sinais de código (< / >), para o software da empresa
const Code = ({ color = 'currentColor' }: Code_Props) => (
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
    <path d="M8.5 7.5 4 12l4.5 4.5" />
    <path d="M15.5 7.5 20 12l-4.5 4.5" />
    <path d="M13.5 5.5l-3 13" />
  </svg>
);

export default Code;
