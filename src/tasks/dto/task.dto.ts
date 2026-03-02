import {
  IsString,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsEnum,
  IsDateString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TaskPriority } from '../task.entity';

export class CreateTaskDto {
  @ApiProperty({ example: 'email', description: 'Type of the task to process' })
  @IsString()
  @IsNotEmpty()
  type: string;

  @ApiProperty({
    example: { to: 'admin@example.com', subject: 'Hello' },
    description: 'JSON payload for the worker',
  })
  @IsObject()
  @IsNotEmpty()
  payload: any;

  @ApiProperty({
    example: 'uniq-key-12345',
    description: 'Idempotency key to prevent duplicate processing',
  })
  @IsString()
  @IsNotEmpty()
  idempotency_key: string;

  @ApiPropertyOptional({ enum: TaskPriority, default: TaskPriority.NORMAL })
  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;

  @ApiPropertyOptional({
    example: '2026-04-01T12:00:00Z',
    description: 'Optional delayed execution time',
  })
  @IsOptional()
  @IsDateString()
  scheduled_at?: string;
}
