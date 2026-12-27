import { UpdateSoftwareComponentDto } from '../../dto/software-component.dto';
import { SoftwareComponentInput } from '../../repositories/software-repository';

const text = (value: string | null) => value?.trim() || null;

/** O que um formulário de uma parte muda: só os campos que vieram, os textos vazios a nulo. */
export function softwareComponentData(
  dto: UpdateSoftwareComponentDto,
): Partial<SoftwareComponentInput> {
  const data: Partial<SoftwareComponentInput> = {};
  if (dto.name !== undefined) data.name = dto.name.trim();
  if (dto.kind !== undefined) data.kind = dto.kind;
  if (dto.status !== undefined) data.status = dto.status;
  if (dto.url !== undefined) data.url = text(dto.url);
  if (dto.storeUrl !== undefined) data.storeUrl = text(dto.storeUrl);
  if (dto.version !== undefined) data.version = text(dto.version);
  if (dto.notes !== undefined) data.notes = dto.notes.trim();
  return data;
}
