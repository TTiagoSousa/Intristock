import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGoogleRepository } from '../repositories/prisma/prisma-google-repository';
import { UpdateGoogleConnectionDto } from '../dto/google.dto';
import { assertGoogleAccess } from './assertGoogleAccess';
import { findGoogleConnectionOfCompany } from './findGoogleConnectionOfCompany';
import { googleConnectionView } from './googleConnectionView';

/** Pausar ou retomar uma ligação (em pausa, as regras e os passos não a usam). */
export async function updateGoogleConnection(
  userId: string,
  companyId: string,
  connectionId: string,
  dto: UpdateGoogleConnectionDto,
  repository: PrismaGoogleRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertGoogleAccess(userId, companyId, companyRepository, true);
  await findGoogleConnectionOfCompany(companyId, connectionId, repository);
  await repository.updateConnection(connectionId, { status: dto.status });
  const updated = await repository.findConnection(companyId, connectionId);
  return googleConnectionView(updated!);
}
