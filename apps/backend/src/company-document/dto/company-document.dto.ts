import { IsIn, IsUUID } from 'class-validator';
import { DOCUMENT_ENTITY_TYPES } from '../helpers/documentPermission';

// O registo a que os documentos se prendem: na lista (query) e no carregar (campos do multipart)
export class CompanyDocumentTargetDto {
  @IsIn(DOCUMENT_ENTITY_TYPES)
  entityType: string;

  @IsUUID()
  entityId: string;
}
