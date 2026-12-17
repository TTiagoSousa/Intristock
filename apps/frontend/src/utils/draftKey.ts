// A chave de uma linha de um formulário que ainda não tem id (uma taxa, um
// reforço, uma condição): fica com a linha quando as outras saem ou mudam de
// lugar, ao contrário do índice, que passava o estado de uma linha à seguinte.
let next = 0;

export const draftKey = () => `draft-${++next}`;
