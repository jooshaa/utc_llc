import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import Redis from 'ioredis';

const RATE_LIMITS: Record<string, { max: number; timeWindow: number }> = {
  email: { max: 5, timeWindow: 60 },
  report: { max: 2, timeWindow: 60 },
};

@Injectable()
export class RateLimitGuard implements CanActivate {
  private redisClient: Redis;

  constructor() {
    this.redisClient = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
    });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId = request.user?.userId;
    const taskType = request.body?.type;

    if (!userId || !taskType || !RATE_LIMITS[taskType]) {
      return true;
    }

    const limitConfig = RATE_LIMITS[taskType];
    const redisKey = `rate_limit:${userId}:${taskType}`;

    const currentCount = await this.redisClient.incr(redisKey);

    if (currentCount === 1) {
      await this.redisClient.expire(redisKey, limitConfig.timeWindow);
    }

    if (currentCount > limitConfig.max) {
      throw new HttpException(
        `Rate limit exceeded for task type '${taskType}'. Maximum ${limitConfig.max} allowed per ${limitConfig.timeWindow}s.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
