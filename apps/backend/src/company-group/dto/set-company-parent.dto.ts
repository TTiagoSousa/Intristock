import { IsUUID, ValidateIf } from 'class-validator';

export class SetCompanyParentDto {
  // A empresa-mãe; `null` tira-a (a empresa deixa de estar num grupo)
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  parentId: string | null;
}
