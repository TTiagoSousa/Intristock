import { BadRequestException } from '@nestjs/common';
import { CompanyAsset } from 'src/generated/prisma/client/client';

/** Uma máquina só tem horas entre o dia em que se comprou e o dia em que saiu. */
export function assertUsageDate(
  asset: Pick<CompanyAsset, 'name' | 'acquisitionDate' | 'disposedAt'>,
  date: Date,
) {
  const dayOf = (value: Date) => value.toISOString().slice(0, 10);
  if (dayOf(date) < dayOf(asset.acquisitionDate)) {
    throw new BadRequestException(
      `"${asset.name}" só foi adquirido a ${dayOf(asset.acquisitionDate)} — não pode ter horas antes disso`,
    );
  }
  if (asset.disposedAt && dayOf(date) > dayOf(asset.disposedAt)) {
    throw new BadRequestException(
      `"${asset.name}" saiu a ${dayOf(asset.disposedAt)} — não pode ter horas depois disso`,
    );
  }
}
