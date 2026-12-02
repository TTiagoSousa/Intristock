// As filas por chave (só neste processo: o backend corre num só)
const queues = new Map<string, Promise<unknown>>();

/**
 * Corre `run` depois das que já estão na fila da mesma chave: a verificação e a gravação
 * ficam juntas, por isso dois pedidos ao mesmo tempo (um clique duplo) não veem os dois o
 * mesmo estado. A chave diz o que se protege (um mercado num portefólio, um bem).
 */
export function serializeByKey<T>(key: string, run: () => Promise<T>): Promise<T> {
  const next = (queues.get(key) ?? Promise.resolve()).catch(() => undefined).then(run);
  queues.set(key, next);
  void next
    .catch(() => undefined)
    .then(() => {
      if (queues.get(key) === next) queues.delete(key);
    });
  return next;
}
