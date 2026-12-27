import { SoftwareDetailsDto } from '../dto/software.dto';
import { SoftwareInput } from '../repositories/software-repository';
import { normalizeTechStack } from './normalizeTechStack';

const day = (value: string | null) =>
  value ? new Date(`${value}T00:00:00Z`) : null;

// Um texto opcional: vazio grava-se como nulo
const text = (value: string | null) => value?.trim() || null;

/**
 * O que um formulário de software muda (sem o nome, o tipo e as etiquetas): só os campos que
 * vieram (`undefined` fica como estava), os textos sem espaços à volta e os vazios a nulo.
 */
export function softwareDetailsData(
  dto: SoftwareDetailsDto,
): Partial<SoftwareInput> {
  const data: Partial<SoftwareInput> = {};
  if (dto.status !== undefined) data.status = dto.status;
  if (dto.pricingModel !== undefined) data.pricingModel = dto.pricingModel;
  if (dto.tagline !== undefined) data.tagline = text(dto.tagline);
  if (dto.description !== undefined) data.description = dto.description.trim();
  if (dto.color !== undefined) data.color = dto.color;
  if (dto.ownerId !== undefined) data.ownerId = dto.ownerId;
  if (dto.techStack !== undefined)
    data.techStack = normalizeTechStack(dto.techStack);
  if (dto.license !== undefined) data.license = text(dto.license);
  if (dto.audience !== undefined) data.audience = text(dto.audience);
  if (dto.currentVersion !== undefined)
    data.currentVersion = text(dto.currentVersion);
  if (dto.website !== undefined) data.website = text(dto.website);
  if (dto.docsUrl !== undefined) data.docsUrl = text(dto.docsUrl);
  if (dto.supportEmail !== undefined)
    data.supportEmail = text(dto.supportEmail);
  if (dto.startedAt !== undefined) data.startedAt = day(dto.startedAt);
  if (dto.launchedAt !== undefined) data.launchedAt = day(dto.launchedAt);
  return data;
}
