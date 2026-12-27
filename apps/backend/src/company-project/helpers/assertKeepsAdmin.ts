import { BadRequestException } from '@nestjs/common';
import { CompanyProjectMember } from 'src/generated/prisma/client/client';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';

/** Fica sempre um admin na lista do projeto: o último não sai nem deixa de o ser. */
export async function assertKeepsAdmin(
  member: CompanyProjectMember,
  nextRole: string | null,
  projectRepository: PrismaCompanyProjectRepository,
) {
  if (member.role !== 'admin' || nextRole === 'admin') return;
  if ((await projectRepository.countAdmins(member.projectId)) <= 1) {
    throw new BadRequestException(
      'O projeto fica sempre com um admin — põe outro antes',
    );
  }
}
