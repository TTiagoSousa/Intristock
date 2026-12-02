import { PrismaPlatformRepository } from '../repositories/prisma/prisma-platform-repository';

// Com `types`, só as desses tipos (a lista dos bancos de uma conta bancária não traz as prop firms)
export async function findAllPlatforms(platformRepository: PrismaPlatformRepository, types?: string[]) {
  return platformRepository.findAll(types?.length ? types : undefined);
}
