import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { CheckGithubTokenDto } from '../../dto/github.dto';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { checkGithubToken } from './checkGithubToken';

/**
 * O primeiro passo de ligar um repositório: valida o token e devolve a conta e os repositórios
 * que ele vê (com um só, se pode escrever nas issues). Nada se grava nem se escreve no GitHub.
 */
export async function checkGithubConnection(
  userId: string,
  companyId: string,
  dto: CheckGithubTokenDto,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.edit',
  );
  const { account, repositories } = await checkGithubToken(dto.token.trim());
  return { account, repositories };
}
