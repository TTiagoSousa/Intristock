import { SoftwareLabelView } from '../repositories/software-repository';

/** As etiquetas de um software como o ecrã as quer: a lista delas, sem a tabela de ligação. */
export function flattenSoftwareLabels<
  T extends { labels: { label: SoftwareLabelView }[] },
>(row: T): Omit<T, 'labels'> & { labels: SoftwareLabelView[] } {
  return { ...row, labels: row.labels.map((link) => link.label) };
}
