import { useState } from 'react';
import { draftKey } from '../utils/draftKey';

/**
 * Chaves estáveis para as linhas de uma lista que não têm id (e que vão assim no
 * pedido, por isso a chave não pode ir nelas): uma chave por posição que sai com
 * a linha (`removeAt`). Se a lista crescer, as novas ganham chave; se encolher
 * por outra via, saem as do fim.
 */
export const useRowKeys = (count: number) => {
  const [keys, setKeys] = useState<string[]>(() => Array.from({ length: count }, draftKey));
  let current = keys;
  if (keys.length !== count) {
    current =
      count > keys.length ? [...keys, ...Array.from({ length: count - keys.length }, draftKey)] : keys.slice(0, count);
    // Acertar o estado durante o render (o padrão do React para estado derivado)
    setKeys(current);
  }
  const removeAt = (index: number) => setKeys((list) => list.filter((_, i) => i !== index));
  return { keys: current, removeAt };
};
