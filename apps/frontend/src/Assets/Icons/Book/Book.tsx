interface Book_Props {
  color?: string;
}

// Um caderno, para o diário dos trades
const Book = ({ color = 'currentColor' }: Book_Props) => (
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
    <path d="M5.5 4.5h11a2 2 0 0 1 2 2v13h-11a2 2 0 0 1-2-2v-13Z" />
    <path d="M5.5 17.5a2 2 0 0 1 2-2h11M9.5 8.5h5" />
  </svg>
);

export default Book;
