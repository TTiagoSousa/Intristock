import { BadRequestException, NotFoundException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyDocumentRepository } from '../repositories/prisma/prisma-company-document-repository';
import {
  DocumentAction,
  documentPermission,
  DocumentEntityType,
  isDocumentEntityType,
} from './documentPermission';

/**
 * Antes de qualquer coisa com um documento: o tipo é dos aceites, quem pede tem a permissão da
 * área do registo e o registo é mesmo desta empresa — sem esse teste, quem soubesse um id
 * prendia (ou lia) documentos de outra empresa através de uma sua.
 */
export async function assertDocumentAccess(
  userId: string,
  companyId: string,
  entityType: string,
  entityId: string,
  action: DocumentAction,
  companyRepository: PrismaCompanyRepository,
  documentRepository: PrismaCompanyDocumentRepository,
): Promise<DocumentEntityType> {
  if (!isDocumentEntityType(entityType)) {
    throw new BadRequestException('Tipo de registo inválido');
  }

  const company = await assertCompanyAccess(
    userId,
    companyId,
    companyRepository,
    {
      notYours: 'Não podes gerir documentos de uma empresa que não é tua',
      permission: documentPermission(entityType, action),
    },
  );

  // Uma lista de permissões não vê o estado da empresa: uma desativada não aceita ficheiros novos
  if (action !== 'view' && company.status === 'inactive') {
    throw new BadRequestException(
      `A empresa "${company.name}" está desativada — reativa-a nas definições para voltar a registar`,
    );
  }

  const owner = await documentRepository.findEntityCompanyId(
    entityType,
    entityId,
  );
  if (owner !== companyId) {
    throw new NotFoundException('Registo não encontrado');
  }

  return entityType;
}
