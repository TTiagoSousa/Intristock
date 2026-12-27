/** Um conflito de chave única (o Prisma P2002): o que se ia gravar já lá está. */
export const isUniqueConflict = (error: unknown) =>
  !!error &&
  typeof error === 'object' &&
  (error as { code?: unknown }).code === 'P2002';
