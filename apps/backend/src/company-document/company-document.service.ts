import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { StorageService } from 'src/storage/storage.service';
import {
  assertFileIsAllowed,
  sanitizeFileName,
} from 'src/company-payment-document/helpers/assertFileIsAllowed';
import { UploadedFile } from 'src/company-payment-document/company-payment-document.service';
import { PrismaCompanyDocumentRepository } from './repositories/prisma/prisma-company-document-repository';
import { assertDocumentAccess } from './helpers/assertDocumentAccess';
import { DocumentAction } from './helpers/documentPermission';

@Injectable()
export class CompanyDocumentService {
  constructor(
    private readonly documentRepository: PrismaCompanyDocumentRepository,
    private readonly companyRepository: PrismaCompanyRepository,
    private readonly storage: StorageService,
  ) {}

  private access(
    userId: string,
    companyId: string,
    entityType: string,
    entityId: string,
    action: DocumentAction,
  ) {
    return assertDocumentAccess(
      userId,
      companyId,
      entityType,
      entityId,
      action,
      this.companyRepository,
      this.documentRepository,
    );
  }

  // O documento, já visto como desta empresa, e a permissão da área dele
  private async findOwned(
    userId: string,
    companyId: string,
    documentId: string,
    action: DocumentAction,
  ) {
    const document = await this.documentRepository.findById(documentId);
    if (!document || document.companyId !== companyId) {
      throw new NotFoundException('Documento não encontrado');
    }
    await this.access(
      userId,
      companyId,
      document.entityType,
      document.entityId,
      action,
    );
    return document;
  }

  async findAll(
    userId: string,
    companyId: string,
    entityType: string,
    entityId: string,
  ) {
    const type = await this.access(
      userId,
      companyId,
      entityType,
      entityId,
      'view',
    );
    return this.documentRepository.findAll(companyId, type, entityId);
  }

  async upload(
    userId: string,
    companyId: string,
    entityType: string,
    entityId: string,
    file: UploadedFile,
  ) {
    const type = await this.access(
      userId,
      companyId,
      entityType,
      entityId,
      'upload',
    );

    // O tipo real sai dos bytes, não do que o cliente disse que era
    const mimeType = assertFileIsAllowed(file);
    const fileName = sanitizeFileName(file.originalname);
    const storageKey = this.storage.buildDocumentKey(
      companyId,
      type,
      entityId,
      fileName,
    );

    // O ficheiro vai primeiro para o storage: se falhar, não fica uma linha a apontar para nada
    await this.storage.put(storageKey, file.buffer, mimeType);

    return this.documentRepository.create(
      {
        companyId,
        entityType: type,
        entityId,
        fileName,
        mimeType,
        size: file.size,
        storageKey,
        storageProvider: this.storage.providerName,
        uploadedById: userId,
      },
      {
        companyId,
        userId,
        entity: 'document',
        action: 'create',
        label: fileName,
        after: { fileName, entityType: type, entityId, size: file.size },
      },
    );
  }

  async download(userId: string, companyId: string, documentId: string) {
    const document = await this.findOwned(
      userId,
      companyId,
      documentId,
      'view',
    );
    const stream = await this.storage.get(
      document.storageKey,
      document.storageProvider,
    );
    return { document, stream };
  }

  async remove(userId: string, companyId: string, documentId: string) {
    const document = await this.findOwned(
      userId,
      companyId,
      documentId,
      'delete',
    );

    // A linha sai primeiro: se fosse ao contrário e a base falhasse, ficava a apontar para nada
    await this.documentRepository.delete(document.id, {
      companyId,
      userId,
      entity: 'document',
      action: 'delete',
      label: document.fileName,
      before: {
        fileName: document.fileName,
        entityType: document.entityType,
        entityId: document.entityId,
        size: document.size,
      },
    });
    await this.storage.delete(document.storageKey, document.storageProvider);
  }
}
