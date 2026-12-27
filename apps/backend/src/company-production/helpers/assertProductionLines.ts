import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyItemRepository } from 'src/company-item/repositories/prisma/prisma-company-item-repository';
import { PrismaCompanyAssetUsageRepository } from 'src/company-asset/repositories/prisma/prisma-company-asset-usage-repository';
import { assertUsageDate } from 'src/company-asset/helpers/assertUsageDate';

interface Lines {
  date: Date;
  outputItemId: string;
  inputs: { itemId: string; quantity: number }[];
  machines: { assetId: string; hours: number }[];
}

/**
 * O que uma produção leva tem de ser desta empresa e fazer sentido: a peça e as
 * matérias-primas são itens de stock (a peça não se gasta a si própria), cada
 * item e cada máquina só uma vez, e as máquinas têm vida útil em horas (é dela
 * que sai o custo por hora) e existiam no dia.
 */
export async function assertProductionLines(
  companyId: string,
  lines: Lines,
  itemRepository: PrismaCompanyItemRepository,
  usageRepository: PrismaCompanyAssetUsageRepository,
) {
  const stockItem = async (itemId: string) => {
    const item = await itemRepository.findById(itemId);
    if (!item || item.companyId !== companyId) {
      throw new BadRequestException('Item inválido');
    }
    if (item.kind !== 'stock') {
      throw new BadRequestException(
        `O item "${item.name}" não é de stock — muda o tipo para "stock" para entrar numa produção`,
      );
    }
    return item;
  };

  await stockItem(lines.outputItemId);

  const itemIds = new Set<string>();
  for (const input of lines.inputs) {
    const item = await stockItem(input.itemId);
    if (input.itemId === lines.outputItemId) {
      throw new BadRequestException(
        `"${item.name}" é o que se faz — não pode ser também uma matéria-prima`,
      );
    }
    if (itemIds.has(input.itemId)) {
      throw new BadRequestException(
        `"${item.name}" está duas vezes nas matérias-primas — junta as quantidades`,
      );
    }
    itemIds.add(input.itemId);
  }

  const assetIds = new Set<string>();
  for (const machine of lines.machines) {
    const asset = await usageRepository.findAsset(machine.assetId);
    if (!asset || asset.companyId !== companyId) {
      throw new BadRequestException('Máquina inválida');
    }
    if (!asset.usefulLifeHours || asset.usefulLifeHours <= 0) {
      throw new BadRequestException(
        `"${asset.name}" não tem vida útil em horas — indica-a no ativo para ter custo por hora`,
      );
    }
    if (assetIds.has(machine.assetId)) {
      throw new BadRequestException(
        `"${asset.name}" está duas vezes nas máquinas — junta as horas`,
      );
    }
    assertUsageDate(asset, lines.date);
    assetIds.add(machine.assetId);
  }
}
