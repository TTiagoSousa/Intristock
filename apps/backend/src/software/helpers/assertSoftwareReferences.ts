import { BadRequestException } from '@nestjs/common';
import { PrismaSoftwareRepository } from '../repositories/prisma/prisma-software-repository';

/**
 * O responsável e as etiquetas de um software têm de ser da empresa: o responsável é o dono ou
 * um membro ativo com conta, e cada etiqueta é uma das dela.
 */
export async function assertSoftwareReferences(
  company: { id: string; createdById: string },
  refs: { ownerId?: string | null; labelIds?: string[] },
  repository: PrismaSoftwareRepository,
) {
  if (refs.ownerId) {
    const people = await repository.findPeople(company.id, company.createdById);
    if (!people.some((person) => person.id === refs.ownerId))
      throw new BadRequestException(
        'O responsável tem de ser o dono ou um membro da empresa com conta',
      );
  }
  if (refs.labelIds?.length) {
    const unique = [...new Set(refs.labelIds)];
    if ((await repository.countLabels(company.id, unique)) !== unique.length)
      throw new BadRequestException('Uma das etiquetas não é desta empresa');
  }
}
