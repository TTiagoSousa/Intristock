// Sem window (os testes do vitest correm no Node) fica o endereço de desenvolvimento
const BASE_URL =
  import.meta.env.VITE_API_URL ||
  (typeof window === 'undefined'
    ? 'http://localhost:3333'
    : `${window.location.protocol}//${window.location.hostname}:3333`);

export { BASE_URL };