const NAME_MAX = 80;

/**
 * O nome de uma regra sem nome: o primeiro caminho de etiquetas, senão a condição
 * (o remetente ou o assunto), senão o tipo de envio.
 */
export function ruleAutoName(fields: {
  labelPaths?: { path: string }[] | null;
  fromContains?: string[] | null;
  subjectContains?: string[] | null;
  mailKind?: string | null;
}): string {
  const path = fields.labelPaths?.find((entry) => entry.path.trim())?.path;
  const from = fields.fromContains?.find((value) => value.trim());
  const subject = fields.subjectContains?.find((value) => value.trim());
  const name =
    path?.trim() ??
    (from ? `De ${from.trim()}` : null) ??
    (subject ? `Assunto ${subject.trim()}` : null) ??
    (fields.mailKind === 'bulk'
      ? 'Publicidade'
      : fields.mailKind === 'direct'
        ? 'Emails diretos'
        : 'Regra');
  return name.slice(0, NAME_MAX);
}
