import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ProjectStatus, ProjectType } from '../common/enums.js';

export class CreateProjectDto {
  @IsString()
  @MaxLength(160)
  title: string;

  @IsString()
  description: string;

  @IsString()
  instructions: string;

  @IsEnum(ProjectType)
  type: ProjectType;

  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;

  @IsInt()
  @Min(1)
  @Max(100_000)
  payPerTaskKes: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3600)
  minSeconds?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  labels?: string[];
}

export class TaskInputDto {
  @IsObject()
  payload: Record<string, unknown>;
}

export class AddTasksDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TaskInputDto)
  tasks: TaskInputDto[];
}

export class UpdateProjectStatusDto {
  @IsEnum(ProjectStatus)
  status: ProjectStatus;
}
