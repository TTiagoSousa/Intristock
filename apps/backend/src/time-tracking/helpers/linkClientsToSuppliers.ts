import { PrismaCompanySupplierRepository } from 'src/company-supplier/repositories/prisma/prisma-company-supplier-repository';
import { generateSupplierSlug } from 'src/company-supplier/helpers/generateSupplierSlug';
import { PrismaTimeTrackingRepository } from '../repositories/prisma/prisma-time-tracking-repository';

const key = (name: string) => name.trim().toLocaleLowerCase('pt-PT');

/**
 * Os clientes da app que ainda não estão ligados a um cliente (fornecedor) da empresa: ligam-se
 * ao da empresa com o mesmo nome (sem contar maiúsculas) ou, sem nenhum, cria-se um (empresa, de
 * pagamento direto). Assim o que um cliente paga entra sempre nos Pagamentos da empresa. Os
 * arquivados ficam como estão. Devolve quantos ligou e quantos criou.
 */
export async function linkClientsToSuppliers(
  companyId: string,
  connectionId: string,
  repository: PrismaTimeTrackingRepository,
  supplierRepository: PrismaCompanySupplierRepository,
) {
  const unlinked = await repository.findUnlinkedClients(connectionId);
  if (!unlinked.length) return { linked: 0, created: 0 };
  const byName = new Map((await repository.findSupplierNames(companyId)).map((row) => [key(row.name), row.id]));

  let linked = 0;
  let created = 0;
  for (const client of unlinked) {
    let supplierId = byName.get(key(client.name));
    if (supplierId) linked++;
    else {
      const slug = await generateSupplierSlug(companyId, client.name, supplierRepository);
      const supplier = await supplierRepository.create({
        companyId,
        name: client.name.trim(),
        slug,
        type: 'company',
        // Um cliente não tem conta para onde se lhe paga
        paymentMethod: 'direct',
      });
      supplierId = supplier.id;
      byName.set(key(client.name), supplierId);
      created++;
    }
    await repository.updateClient(client.id, { supplierId });
  }
  return { linked, created };
}
