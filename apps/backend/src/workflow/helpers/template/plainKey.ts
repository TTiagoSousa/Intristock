/** Um nome sem acentos nem maiúsculas (`Descrição` e `descricao` são o mesmo campo). */
export const plainKey = (key: string) =>
  key.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
