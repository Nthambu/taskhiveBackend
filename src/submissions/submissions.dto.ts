import {
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class SubmitTaskDto {
  @IsUUID()
  taskId: string;

  @IsObject()
  answer: Record<string, unknown>;

  @IsInt()
  @Min(0)
  @Max(86_400)
  timeSpentSec: number;
}

export class ReviewDto {
  @IsBoolean()
  approve: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
