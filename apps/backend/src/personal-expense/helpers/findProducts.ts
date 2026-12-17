import { pickDisplayCurrency } from 'src/currency/helpers/pickDisplayCurrency';
import { CurrencyService } from 'src/currency/currency.service';
import { PrismaPersonalExpenseRepository } from '../repositories/prisma/prisma-personal-expense-repository';
import { ExpenseCurrency } from '../repositories/personal-expense-repository';
import { ProductsQueryDto } from '../dto/personal-expense.dto';
import { resolveOptionalPage } from 'src/common/page-query';

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Os itens da pessoa (o catálogo de produtos), cada um com o que se gastou nele
 * nas despesas pagas, numa moeda (a pedida, senão o euro; as outras pelo
 * cotação do dia de cada compra): as compras, a quantidade, o total e o último preço.
 */
export async function findProducts(
  userId: string,
  query: ProductsQueryDto,
  repository: PrismaPersonalExpenseRepository,
  currencyService: CurrencyService,
) {
  const [products, purchases] = await Promise.all([
    repository.findProducts(userId),
    repository.findProductPurchases(userId),
  ]);
  const target: ExpenseCurrency | null = await pickDisplayCurrency(
    query.currencyId,
    [],
    repository,
  );
  const converter = await currencyService.converter(
    target,
    purchases.map((purchase) => ({
      currency: purchase.expense.currency,
      day: purchase.expense.date.toISOString().slice(0, 10),
      hour: purchase.expense.rateHour,
    })),
  );
  const convert = converter.convert;

  const stats = new Map<
    string,
    {
      count: number;
      quantity: number;
      total: number;
      lastPrice: number;
      lastDate: string;
    }
  >();
  for (const purchase of purchases) {
    if (!purchase.productId || purchase.expense.status !== 'paid') continue;
    const date = purchase.expense.date.toISOString().slice(0, 10);
    const entry = stats.get(purchase.productId) ?? {
      count: 0,
      quantity: 0,
      total: 0,
      lastPrice: 0,
      lastDate: '',
    };
    entry.count += 1;
    entry.quantity += Number(purchase.quantity);
    entry.total += convert(
      Number(purchase.amount),
      purchase.expense.currency,
      date,
      purchase.expense.rateHour,
    );
    if (date >= entry.lastDate) {
      entry.lastDate = date;
      entry.lastPrice = convert(
        Number(purchase.unitPrice),
        purchase.expense.currency,
        date,
        purchase.expense.rateHour,
      );
    }
    stats.set(purchase.productId, entry);
  }

  const all = products.map((product) => {
      const entry = stats.get(product.id);
      return {
        id: product.id,
        name: product.name,
        brand: product.brand,
        unit: product.unit,
        categoryId: product.categoryId,
        count: entry?.count ?? 0,
        quantity: round(entry?.quantity ?? 0),
        total: round(entry?.total ?? 0),
        lastPrice: entry ? round(entry.lastPrice) : null,
        lastDate: entry?.lastDate || null,
      };
    });

  const page = resolveOptionalPage(query);
  if (!page) return { currency: target, estimatedRates: converter.estimated(), products: all };

  // Às páginas: a pesquisa e a categoria (com as de dentro), do maior gasto para o
  // menor, e quantos itens tem cada categoria (a árvore do ecrã), de todos
  const categories = query.categoryId && query.categoryId !== 'none' ? await repository.findItemCategories(userId) : [];
  const inCategory = new Set(query.categoryId && query.categoryId !== 'none' ? [query.categoryId] : []);
  for (let grew = inCategory.size > 0; grew; ) {
    grew = false;
    for (const category of categories)
      if (category.parentId && inCategory.has(category.parentId) && !inCategory.has(category.id)) {
        inCategory.add(category.id);
        grew = true;
      }
  }
  const term = query.q?.trim().toLowerCase() ?? '';
  const filtered = all
    .filter((product) => !term || `${product.name} ${product.brand ?? ''}`.toLowerCase().includes(term))
    .filter((product) =>
      query.categoryId === 'none'
        ? !product.categoryId
        : !inCategory.size || (product.categoryId !== null && inCategory.has(product.categoryId)),
    )
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const byCategory: Record<string, number> = {};
  for (const product of all) if (product.categoryId) byCategory[product.categoryId] = (byCategory[product.categoryId] ?? 0) + 1;

  return {
    currency: target,
    estimatedRates: converter.estimated(),
    items: filtered.slice(page.skip, page.skip + page.take),
    total: filtered.length,
    counts: { byCategory, uncategorized: all.filter((product) => !product.categoryId).length },
  };
}
