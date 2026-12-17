import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { encryptSecret, secretContext } from 'src/utils/crypto/secret-box';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import { BrokerProvider, ConnectBrokerDto } from '../dto/personal-portfolio.dto';
import { fetchTrading212Account, Trading212Error } from './trading212Client';
import { ensureCashPortfolio } from './syncTrading212';
import { BybitError, findBybitKeyHost } from './bybit/bybitClient';
import { ensureBybitPortfolio } from './bybit/syncBybit';

// A plataforma de cada corretora no catálogo (systemCatalog)
export const TRADING212_PLATFORM = 'Trading 212';
export const PROVIDER_PLATFORMS: Record<BrokerProvider, string> = { trading212: TRADING212_PLATFORM, bybit: 'Bybit' };

/** A conta de uma chave: o número na corretora, a moeda principal (a Bybit não tem) e, na Bybit, o servidor dela. */
export type BrokerAccount = { id: string; currency: string | null; host?: string };

/**
 * Valida a chave na Bybit: tem de ser só de leitura (a app nunca negoceia nem levanta, e uma
 * chave que o pode fazer guardada aqui é um risco a mais). Devolve a conta (o UID).
 */
export async function checkBybitKey(apiKey: string, apiSecret: string): Promise<BrokerAccount> {
  let found: Awaited<ReturnType<typeof findBybitKeyHost>>;
  try {
    found = await findBybitKeyHost(apiKey, apiSecret);
  } catch (error) {
    if (error instanceof BybitError) throw new BadRequestException(error.message);
    throw new BadRequestException('Sem resposta da Bybit');
  }
  if (found.info.readOnly !== 1)
    throw new BadRequestException('A chave da Bybit tem de ser só de leitura (Read-Only)');
  return { id: String(found.info.userID), currency: null, host: found.host };
}

/** Valida a chave na corretora da ligação e devolve a conta dela. */
export async function checkBrokerKey(provider: string, apiKey: string, apiSecret: string): Promise<BrokerAccount> {
  if (provider === 'bybit') return checkBybitKey(apiKey, apiSecret);
  const account = await checkTrading212Key(apiKey, apiSecret);
  return { id: account.id, currency: account.currency ?? null };
}

/** Valida a chave na corretora e devolve a conta dela; uma chave recusada é um 400. */
export async function checkTrading212Key(apiKey: string, apiSecret: string) {
  try {
    return await fetchTrading212Account({ apiKey, apiSecret });
  } catch (error) {
    if (error instanceof Trading212Error) throw new BadRequestException(error.message);
    throw new BadRequestException('Sem resposta da Trading 212');
  }
}

/**
 * Liga uma conta de uma corretora à pessoa (a Trading 212 ou a Bybit): valida a chave,
 * guarda-a cifrada e cria o portefólio dela (só de leitura: o do dinheiro na Trading 212,
 * o «Bybit - Spot» na Bybit). A primeira sincronização (o histórico todo, um a dois
 * minutos) corre a seguir, em fundo.
 */
export async function connectBroker(
  userId: string,
  dto: ConnectBrokerDto,
  repository: PrismaPersonalPortfolioRepository,
) {
  const provider: BrokerProvider = dto.provider ?? 'trading212';
  const platformName = PROVIDER_PLATFORMS[provider];
  const platform = await repository.findBrokerPlatform(platformName);
  if (!platform)
    throw new NotFoundException(`A ${platformName} ainda não está nas plataformas`);

  const apiKey = dto.apiKey.trim();
  const apiSecret = dto.apiSecret.trim();
  const account = await checkBrokerKey(provider, apiKey, apiSecret);
  if (await repository.findConnectionByAccount(userId, platform.id, account.id))
    throw new ConflictException(`Essa conta da ${platformName} já está ligada`);

  const connection = await repository.createConnection({
    userId,
    platformId: platform.id,
    provider,
    // O servidor da Bybit onde a chave vale (o global, o europeu…)
    cursors: account.host ? { host: account.host } : undefined,
    externalAccountId: account.id,
    currencyCode: account.currency ?? null,
    apiKey: encryptSecret(apiKey, secretContext('broker_connection', `${userId}:${account.id}`, 'apiKey')),
    apiSecret: encryptSecret(apiSecret, secretContext('broker_connection', `${userId}:${account.id}`, 'apiSecret')),
    fromDate: dto.fromDate ? new Date(dto.fromDate) : null,
  });
  // Sem o portefólio a ligação não fica (senão a conta ficava "já ligada" e sem nada)
  try {
    if (provider === 'bybit') await ensureBybitPortfolio(connection, repository);
    else await ensureCashPortfolio(connection, account.currency ?? 'EUR', repository);
  } catch (error) {
    await repository.deleteConnection(connection.id).catch(() => undefined);
    throw error;
  }
  return (await repository.findConnectionView(userId, connection.id))!;
}
