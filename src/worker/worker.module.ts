import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TaskProcessor } from './task.processor/task.processor';
import { Task } from '../tasks/task.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Task])],
  providers: [TaskProcessor],
})
export class WorkerModule {}
