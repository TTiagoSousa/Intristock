import { ConflictException } from '@nestjs/common';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { projectIdentifier } from './projectIdentifier';

/**
 * O prefixo de um projeto, único na empresa. Um escolhido que já existe é um 409; um
 * feito do nome ganha um número ("APP" → "APP2").
 */
export async function uniqueIdentifier(
  companyId: string,
  name: string,
  wanted: string | null | undefined,
  projectRepository: PrismaCompanyProjectRepository,
  exceptProjectId?: string,
): Promise<string> {
  const base = projectIdentifier(name, wanted);
  const taken = async (identifier: string) => {
    const found = await projectRepository.findProjectByIdentifier(
      companyId,
      identifier,
    );
    return !!found && found.id !== exceptProjectId;
  };
  if (!(await taken(base))) return base;
  if (wanted?.trim())
    throw new ConflictException(`Já há um projeto com o prefixo "${base}"`);
  for (let n = 2; n < 100; n++) {
    const candidate = `${base.slice(0, 6 - String(n).length)}${n}`;
    if (!(await taken(candidate))) return candidate;
  }
  throw new ConflictException('Escolhe outro prefixo para o projeto');
}
