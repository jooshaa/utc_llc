import { Injectable, Logger } from '@nestjs/common';
import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Task, TaskStatus } from '../../tasks/task.entity';

@Processor('tasks_queue', {
  concurrency: 5,
})
@Injectable()
export class TaskProcessor extends WorkerHost {
  private readonly logger = new Logger(TaskProcessor.name);

  constructor(
    @InjectRepository(Task)
    private tasksRepository: Repository<Task>,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    const taskIdStr = job.data?.id;
    if (!taskIdStr) {
      throw new Error('Missing ID payload');
    }

    const task = await this.tasksRepository.findOne({
      where: { id: taskIdStr },
    });

    if (!task) {
      throw new Error(`Task ${taskIdStr} not found`);
    }
    if (task.status === TaskStatus.CANCELLED) {
      return;
    }

    task.status = TaskStatus.PROCESSING;
    if (!task.started_at) {
      task.started_at = new Date();
    }
    task.attempts += 1;
    await this.tasksRepository.save(task);

    try {
      const workDurationMs = Math.floor(
        Math.random() * (5000 - 2000 + 1) + 2000,
      );
      await new Promise((resolve) => setTimeout(resolve, workDurationMs));

      if (Math.random() < 0.25) {
        throw new Error('Simulated random background processing failure');
      }

      task.status = TaskStatus.COMPLETED;
      task.completed_at = new Date();
      task.last_error = null;
      await this.tasksRepository.save(task);

      return { success: true };
    } catch (error: any) {
      task.last_error = error.message;
      await this.tasksRepository.save(task);
      throw error;
    }
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job, error: Error) {
    this.logger.error(
      `Job ${job.id} failed with err: ${error.message} - attempt ${job.attemptsMade}`,
    );

    if (job.attemptsMade >= job.opts.attempts!) {
      const task = await this.tasksRepository.findOne({
        where: { id: job.data.id },
      });
      if (task) {
        task.status = TaskStatus.FAILED;
        task.last_error = `Permanent Failure: ${error.message}`;
        await this.tasksRepository.save(task);
        this.logger.warn(`Task ${task.id} permanently moved to FAILED state`);
      }
    }
  }
}
