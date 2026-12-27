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
