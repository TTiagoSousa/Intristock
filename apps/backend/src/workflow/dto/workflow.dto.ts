import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  DESCRIPTION_MAX,
  MAX_PARALLEL,
  MAX_RESTARTS,
  MAX_RETENTION_DAYS,
  NAME_MAX,
  ON_ERROR,
  RUN_STATUSES,
  WORKFLOW_ROLES,
} from '../workflow.types';

export class WorkflowSettingsDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_RETENTION_DAYS)
  retentionDays?: number;

  @IsOptional()
  @IsIn(ON_ERROR)
  onError?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RESTARTS)
  maxRestarts?: number;
}

export class CreateWorkflowDto {
  @IsString()
  @MinLength(1)
  @MaxLength(NAME_MAX)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  description?: string;

  @IsOptional()
  @IsUUID()
  softwareId?: string | null;

  @IsOptional()
  @IsUUID()
  projectId?: string | null;

  // O gatilho com que começa (por omissão, à mão)
  @IsOptional()
  @IsString()
  @MaxLength(80)
  trigger?: string;
}

export class UpdateWorkflowDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(NAME_MAX)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  description?: string;

  @IsOptional()
  @IsUUID()
  softwareId?: string | null;

  @IsOptional()
  @IsUUID()
  projectId?: string | null;

  // O desenho vai sempre junto (os passos e as ligações)
  @IsOptional()
  @IsArray()
  nodes?: unknown[];

  @IsOptional()
  @IsArray()
  edges?: unknown[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PARALLEL)
  maxParallel?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => WorkflowSettingsDto)
  settings?: WorkflowSettingsDto;
}

export class SetWorkflowEnabledDto {
  @IsBoolean()
  enabled: boolean;
}

export class WorkflowListQueryDto {
  @IsOptional()
  @IsUUID()
  softwareId?: string;

  @IsOptional()
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @IsIn(['true', 'false'])
  enabled?: string;

  // O estado da última execução (`none`: nunca correu)
  @IsOptional()
  @IsIn([...RUN_STATUSES, 'none'])
  status?: string;
}

export class WorkflowRunsQueryDto {
  @IsOptional()
  @IsIn(RUN_STATUSES)
  status?: string;

  @IsOptional()
  @IsUUID()
  workflowId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  take?: number;
}

export class AddWorkflowMemberDto {
  @IsUUID()
  userId: string;

  @IsIn(WORKFLOW_ROLES)
  role: string;
}

export class UpdateWorkflowMemberDto {
  @IsIn(WORKFLOW_ROLES)
  role: string;
}

// «Correr agora» com dados: o gatilho manual recebe-os (`{{trigger.data.x}}` e `{{x}}`)
export class RunWorkflowDto {
  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;
}

// Uma simulação: o desenho do editor (ainda por guardar), os dados do gatilho e, opcional,
// o passo até onde se simula
export class SimulateWorkflowDto {
  @IsObject()
  graph: { nodes?: unknown; edges?: unknown };

  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  nodeId?: string;
}

// O «Testar passo»: o desenho do editor, o passo, o que os de trás deram e se escreve a sério
export class TestWorkflowNodeDto {
  @IsObject()
  graph: { nodes?: unknown; edges?: unknown };

  @IsString()
  @MaxLength(64)
  nodeId: string;

  @IsOptional()
  @IsObject()
  inputs?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}

// Um workflow a partir de um modelo (o nome e a descrição vêm do ecrã, na língua dele)
export class TemplateWorkflowDto {
  @IsString()
  @MinLength(1)
  @MaxLength(NAME_MAX)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  description?: string;
}

// Um workflow importado (o JSON exportado de outro): fica desligado e de quem o importa
export class ImportWorkflowDto {
  @IsString()
  @MinLength(1)
  @MaxLength(NAME_MAX)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  description?: string;

  @IsObject()
  graph: { nodes?: unknown; edges?: unknown };

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => WorkflowSettingsDto)
  settings?: WorkflowSettingsDto;
}
