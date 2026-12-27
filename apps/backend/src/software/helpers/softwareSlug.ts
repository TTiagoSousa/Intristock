import { slugify } from 'src/company/helpers/generateCompanySlug';
import { RESERVED_SOFTWARE_SLUGS } from '../softwareOptions';

/**
 * O slug de um software, único na empresa (é o que aparece no URL): o nome em minúsculas e
 * sem acentos e, se já está tomado, um contador — "app", "app-2". `isTaken` diz se um slug já
 * é de outro software da empresa. Os caminhos do módulo (`todos`) contam como tomados.
 */
export async function softwareSlug(
  name: string,
  isTaken: (slug: string) => Promise<boolean>,
): Promise<string> {
  const base = slugify(name).slice(0, 80).replace(/-+$/, '') || 'software';
  let candidate = base;
  for (
    let counter = 2;
    RESERVED_SOFTWARE_SLUGS.includes(candidate) || (await isTaken(candidate));
    counter++
  )
    candidate = `${base}-${counter}`;
  return candidate;
}
