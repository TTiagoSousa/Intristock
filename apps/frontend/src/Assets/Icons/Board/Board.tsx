interface Board_Props {
  color?: string;
}

// Um quadro com três colunas de cartões, para os projetos
const Board = ({ color = 'currentColor' }: Board_Props) => (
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
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M9 4v16M15 4v16" />
    <path d="M5.5 8h1.5M11 8h2M17 8h1.5M11 11.5h2M17 11.5h1.5" />
  </svg>
);

export default Board;
