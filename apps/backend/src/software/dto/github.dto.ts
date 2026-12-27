import { Type } from 'class-transformer';
import { GITHUB_ISSUE_STATUSES, GithubIssueStatus } from '../softwareOptions';
import {
  IsBoolean,
  IsIn,
  IsInt,
  Max,
  Min,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

// De quantos em quantos minutos os workflows veem as issues e os PRs novos
export const GITHUB_POLL_MINUTES = [5, 15, 60] as const;

/** O token (fine-grained, de um repositório): devolve a conta e os repositórios que vê (nada se grava). */
export class CheckGithubTokenDto {
  @IsString()
  @MinLength(10)
  @MaxLength(400)
  token: string;
}

/** Uma ligação nova: o token e o único repositório dele que fica (já ligado ao software). */
export class CreateGithubConnectionDto extends CheckGithubTokenDto {
  // O id do repositório no GitHub (um dos que o check devolveu)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  githubId: number;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  softwareId?: string | null;

  // Sem nome, o do repositório
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsIn(GITHUB_POLL_MINUTES)
  pollMinutes?: number;
}

export class UpdateGithubConnectionDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsIn(GITHUB_POLL_MINUTES)
  pollMinutes?: number;

  @IsOptional()
  @IsBoolean()
  paused?: boolean;

  // Trocar o token (validado: tem de ver o repositório da ligação)
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(400)
  token?: string;
}

export class UpdateGithubRepositoryDto {
  // Nulo = sem software
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  softwareId?: string | null;

  @IsOptional()
  @IsBoolean()
  watched?: boolean;
}

/** Uma ligação antiga com vários repositórios: o que fica com esta chave. */
export class KeepGithubRepositoryDto {
  @IsUUID()
  repositoryId: string;
}

/** O estado de uma issue ou PR no IntriStock. */
export class UpdateGithubIssueDto {
  @IsIn(GITHUB_ISSUE_STATUSES)
  status: GithubIssueStatus;
}

// Quantas issues de cada coluna vêm de cada vez (o «Carregar mais» pede as seguintes)
export const ISSUES_PAGE_SIZE = 50;

/**
 * A lista das issues de um software, com os filtros feitos na base. Sem `status` vem cada
 * coluna (as primeiras `take` de cada uma e os totais); com `status`, só essa coluna a partir
 * de `skip`.
 */
export class SoftwareIssuesQueryDto {
  @IsOptional()
  @IsIn(GITHUB_ISSUE_STATUSES)
  status?: GithubIssueStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  skip?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  take?: number;

  @IsOptional()
  @IsIn(['issue', 'pull'])
  kind?: 'issue' | 'pull';

  @IsOptional()
  @IsIn(['open', 'closed'])
  state?: 'open' | 'closed';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  author?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
