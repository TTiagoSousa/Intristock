interface Workflow_Props {
  color?: string;
}

// Três passos ligados (um gatilho que se divide em dois), para os workflows
const Workflow = ({ color = 'currentColor' }: Workflow_Props) => (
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
    <rect x="3" y="9" width="6" height="6" rx="1.5" />
    <rect x="15" y="3" width="6" height="6" rx="1.5" />
    <rect x="15" y="15" width="6" height="6" rx="1.5" />
    <path d="M9 12h2.5a1.5 1.5 0 0 0 1.5-1.5V7.5A1.5 1.5 0 0 1 14.5 6H15" />
    <path d="M13 12v4.5a1.5 1.5 0 0 0 1.5 1.5H15" />
  </svg>
);

export default Workflow;
