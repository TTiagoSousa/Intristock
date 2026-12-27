import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  COMMENT_MAX,
  DESCRIPTION_MAX,
  LABEL_MAX,
  LABELS_MAX,
  PROJECT_COLORS,
  PROJECT_ROLES,
  RELATION_KINDS,
  STATE_COLORS,
  STATE_GROUPS,
  TASK_PRIORITIES,
  TITLE_MAX,
} from '../helpers/projectConstants';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class CreateProjectDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;

  // O prefixo das tarefas; sem ele, as iniciais do nome
  @IsOptional()
  @IsString()
  @MaxLength(12)
  identifier?: string;

  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PROJECT_COLORS - 1)
  color?: number;

  @IsOptional()
  @IsUUID()
  softwareId?: string | null;
}

export class ProjectLabelDto {
  @IsString()
  @MinLength(1)
  @MaxLength(LABEL_MAX)
  name: string;

  @IsInt()
  @Min(0)
  @Max(PROJECT_COLORS - 1)
  color: number;
}

export class UpdateProjectDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  identifier?: string;

  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PROJECT_COLORS - 1)
  color?: number;

  // null tira a ligação ao software
  @IsOptional()
  @IsUUID()
  softwareId?: string | null;

  @IsOptional()
  @IsUUID()
  defaultStateId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProjectLabelDto)
  labels?: ProjectLabelDto[];

  // true arquiva, false volta a abrir
  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

export class AddProjectMemberDto {
  @IsUUID()
  userId: string;

  @IsIn(PROJECT_ROLES)
  role: string;
}

export class UpdateProjectMemberDto {
  @IsIn(PROJECT_ROLES)
  role: string;
}

export class CreateStateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  @IsIn(STATE_GROUPS)
  group: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(STATE_COLORS - 1)
  color?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phase?: string | null;
}

export class UpdateStateDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsIn(STATE_GROUPS)
  group?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(STATE_COLORS - 1)
  color?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phase?: string | null;
}

export class DeleteStateQueryDto {
  // Para onde vão as tarefas da coluna (sem ela, só se apaga vazia)
  @IsOptional()
  @IsUUID()
  moveTo?: string;
}

export class ReorderStatesDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  ids: string[];
}

export class CreateModuleDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  description?: string;
}

export class UpdateModuleDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}

export class CreateCycleDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @Matches(DAY)
  startDate: string;

  @Matches(DAY)
  endDate: string;
}

export class UpdateCycleDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @Matches(DAY)
  startDate?: string;

  @IsOptional()
  @Matches(DAY)
  endDate?: string;
}

export class TaskFilterDto {
  @IsOptional()
  @IsUUID()
  stateId?: string;

  // Um id ou "none" (sem responsável)
  @IsOptional()
  @IsString()
  @MaxLength(40)
  assigneeId?: string;

  @IsOptional()
  @IsIn(TASK_PRIORITIES)
  priority?: string;

  @IsOptional()
  @IsString()
  @MaxLength(LABEL_MAX)
  label?: string;

  @IsOptional()
  @IsUUID()
  moduleId?: string;

  // Um id ou "none" (sem ciclo)
  @IsOptional()
  @IsString()
  @MaxLength(40)
  cycleId?: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

class TaskFieldsDto {
  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  description?: string;

  @IsOptional()
  @IsUUID()
  stateId?: string;

  @IsOptional()
  @IsIn(TASK_PRIORITIES)
  priority?: string;

  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LABELS_MAX)
  @IsString({ each: true })
  @MaxLength(LABEL_MAX, { each: true })
  labels?: string[];

  @IsOptional()
  @Matches(DAY)
  startDate?: string | null;

  @IsOptional()
  @Matches(DAY)
  dueDate?: string | null;

  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @IsOptional()
  @IsUUID()
  cycleId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsUUID('all', { each: true })
  moduleIds?: string[];
}

export class CreateTaskDto extends TaskFieldsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TITLE_MAX)
  title: string;
}

export class UpdateTaskDto extends TaskFieldsDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(TITLE_MAX)
  title?: string;

  // Arrastar: fica antes desta tarefa (ou a seguir a `afterId`) na coluna de destino
  @IsOptional()
  @IsUUID()
  beforeId?: string | null;

  @IsOptional()
  @IsUUID()
  afterId?: string | null;

  @IsOptional()
  @IsNumber()
  position?: number;
}

export class CommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(COMMENT_MAX)
  body: string;
}

export class LinkDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsString()
  @MaxLength(2000)
  url: string;
}

export class RelationDto {
  @IsIn(RELATION_KINDS)
  kind: string;

  // "from": esta tarefa bloqueia/duplica a outra; "to": a outra bloqueia/duplica esta
  @IsOptional()
  @IsIn(['from', 'to'])
  direction?: 'from' | 'to';

  // A outra tarefa pela chave ("APP-12") ou pelo id
  @IsOptional()
  @IsString()
  @MaxLength(30)
  key?: string;

  @IsOptional()
  @IsUUID()
  taskId?: string;
}
