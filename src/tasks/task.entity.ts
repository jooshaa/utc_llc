import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { User } from '../users/user.entity';

export enum TaskPriority {
  HIGH = 'high',
  NORMAL = 'normal',
  LOW = 'low',
}

export enum TaskStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
}

@Entity('tasks')
@Index(['user_id'])
@Index(['status'])
@Index(['type'])
@Index(['scheduled_at'])
export class Task {
  @ApiProperty({ description: 'The unique UUID of the task' })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ description: 'UUID of the user who owns the task' })
  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ApiProperty({
    description: 'The type string used for routing and rate-limiting',
  })
  @Column()
  type: string;

  @ApiProperty({
    enum: TaskPriority,
    description: 'Priority of the task in the queue',
  })
  @Column({
    type: 'enum',
    enum: TaskPriority,
    default: TaskPriority.NORMAL,
  })
  priority: TaskPriority;

  @ApiProperty({ description: 'General JSON payload for the worker logic' })
  @Column({ type: 'jsonb' })
  payload: any;

  @ApiProperty({ enum: TaskStatus, description: 'Current status of the task' })
  @Column({
    type: 'enum',
    enum: TaskStatus,
    default: TaskStatus.PENDING,
  })
  status: TaskStatus;

  @ApiProperty({
    description: 'Unique string to prevent duplicate processing operations',
  })
  @Column({ unique: true })
  @Index({ unique: true })
  idempotency_key: string;

  @ApiProperty({
    description: 'Number of times the worker attempted to process this task',
  })
  @Column({ default: 0 })
  attempts: number;

  @ApiProperty({
    description: 'String detailing why the task failed processing',
    required: false,
    nullable: true,
  })
  @Column({ type: 'text', nullable: true })
  last_error: string | null;

  @ApiProperty({
    description:
      'When the task should be pushed into the queue for execution (delayed execution)',
    required: false,
    nullable: true,
  })
  @Column({ type: 'timestamp', nullable: true })
  scheduled_at: Date | null;

  @ApiProperty({
    description: 'When the worker picked up the task',
    required: false,
    nullable: true,
  })
  @Column({ type: 'timestamp', nullable: true })
  started_at: Date | null;

  @ApiProperty({
    description: 'When the worker successfully completed the task',
    required: false,
    nullable: true,
  })
  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date | null;

  @ApiProperty({ description: 'When the task record was created' })
  @CreateDateColumn()
  created_at: Date;

  @ApiProperty({ description: 'When the task record was last updated' })
  @UpdateDateColumn()
  updated_at: Date;
}
