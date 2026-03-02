import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Task, TaskStatus, TaskPriority } from './task.entity';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private tasksRepository: Repository<Task>,
    @InjectQueue('tasks_queue')
    private tasksQueue: Queue,
  ) {}

  async create(
    userId: string,
    type: string,
    payload: any,
    idempotencyKey: string,
    priority: string = 'normal',
    scheduledAt?: Date,
  ): Promise<Task> {
    try {
      const task = this.tasksRepository.create({
        user_id: userId,
        type,
        payload,
        idempotency_key: idempotencyKey,
        priority: priority as any,
        scheduled_at: scheduledAt,
        status: TaskStatus.PENDING,
      });

      const savedTask = await this.tasksRepository.save(task);

      const bullPriority =
        priority === TaskPriority.HIGH
          ? 1
          : priority === TaskPriority.LOW
            ? 3
            : 2;

      let delay = 0;
      if (scheduledAt) {
        const diffTime = new Date(scheduledAt).getTime() - Date.now();
        delay = diffTime > 0 ? diffTime : 0;
      }

      await this.tasksQueue.add(
        type,
        { id: savedTask.id },
        {
          jobId: savedTask.id,
          priority: bullPriority,
          delay,
        },
      );

      return savedTask;
    } catch (error: any) {
      if (error.code === '23505') {
        throw new ConflictException(
          'Task with this idempotency key already exists',
        );
      }
      throw error;
    }
  }

  async cancel(
    taskId: string,
    userId: string,
    isAdmin: boolean = false,
  ): Promise<Task> {
    const whereClause: any = { id: taskId };
    if (!isAdmin) {
      whereClause.user_id = userId;
    }

    const task = await this.tasksRepository.findOne({ where: whereClause });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (task.status !== TaskStatus.PENDING) {
      throw new ConflictException('Only PENDING tasks can be cancelled');
    }

    task.status = TaskStatus.CANCELLED;
    const updatedTask = await this.tasksRepository.save(task);

    const job = await this.tasksQueue.getJob(task.id);
    if (job) {
      const state = await job.getState();
      if (
        state === 'delayed' ||
        state === 'waiting' ||
        state === 'prioritized'
      ) {
        await job.remove();
      }
    }

    return updatedTask;
  }

  async findAll(
    userId?: string,
    isAdmin: boolean = false,
    query: {
      status?: string;
      type?: string;
      startDate?: string;
      endDate?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const qb = this.tasksRepository.createQueryBuilder('task');

    if (!isAdmin && userId) {
      qb.where('task.user_id = :userId', { userId });
    }

    if (query.status) {
      qb.andWhere('task.status = :status', { status: query.status });
    }

    if (query.type) {
      qb.andWhere('task.type = :type', { type: query.type });
    }

    if (query.startDate) {
      qb.andWhere('task.created_at >= :startDate', {
        startDate: new Date(query.startDate),
      });
    }

    if (query.endDate) {
      qb.andWhere('task.created_at <= :endDate', {
        endDate: new Date(query.endDate),
      });
    }

    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 10;
    const skip = (page - 1) * limit;

    qb.orderBy('task.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async reprocess(taskId: string): Promise<Task> {
    const task = await this.tasksRepository.findOne({ where: { id: taskId } });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (task.status !== TaskStatus.FAILED) {
      throw new ConflictException('Only FAILED tasks can be reprocessed');
    }

    task.status = TaskStatus.PENDING;
    task.attempts = 0;
    task.last_error = null;
    task.started_at = null;
    task.completed_at = null;

    const updatedTask = await this.tasksRepository.save(task);

    const bullPriority =
      task.priority === TaskPriority.HIGH
        ? 1
        : task.priority === TaskPriority.LOW
          ? 3
          : 2;

    await this.tasksQueue.add(
      task.type,
      { id: task.id },
      {
        jobId: task.id,
        priority: bullPriority,
      },
    );

    return updatedTask;
  }

  async getMetrics() {
    const totalTasks = await this.tasksRepository.count();

    const statusCountsRaw = await this.tasksRepository
      .createQueryBuilder('task')
      .select('task.status', 'status')
      .addSelect('COUNT(task.id)', 'count')
      .groupBy('task.status')
      .getRawMany();

    const countsByStatus = statusCountsRaw.reduce((acc, curr) => {
      acc[curr.status] = parseInt(curr.count, 10);
      return acc;
    }, {});

    const avgTimeRaw = await this.tasksRepository.query(`
            SELECT AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) as avg_time_seconds
            FROM tasks
            WHERE status = '${TaskStatus.COMPLETED}' AND completed_at IS NOT NULL AND started_at IS NOT NULL
        `);

    const averageProcessingTimeMs = avgTimeRaw[0]?.avg_time_seconds
      ? Math.round(parseFloat(avgTimeRaw[0].avg_time_seconds) * 1000)
      : 0;

    return {
      totalTasks,
      countsByStatus,
      averageProcessingTimeMs,
    };
  }
}
