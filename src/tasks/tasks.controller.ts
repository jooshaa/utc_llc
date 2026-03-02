import {
    Controller,
    Get,
    Post,
    Body,
    Param,
    Query,
    UseGuards,
    Request,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiBearerAuth,
    ApiResponse,
    ApiQuery,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { TasksService } from './tasks.service';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../users/user.entity';
import { RateLimitGuard } from './guards/rate-limit.guard';
import { CreateTaskDto } from './dto/task.dto';

@ApiTags('Task Management')
@ApiBearerAuth()
@Controller('tasks')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class TasksController {
    constructor(private readonly tasksService: TasksService) { }

    @Post()
    @Roles(UserRole.USER, UserRole.ADMIN)
    @UseGuards(RateLimitGuard)
    @ApiOperation({ summary: 'Create and enqueue a new background task' })
    @ApiResponse({
        status: 201,
        description: 'Task successfully created and enqueued',
    })
    @ApiResponse({
        status: 429,
        description: 'Rate limit exceeded for task type',
    })
    create(@Request() req: any, @Body() body: CreateTaskDto) {
        return this.tasksService.create(
            req.user.userId,
            body.type,
            body.payload,
            body.idempotency_key,
            body.priority,
            body.scheduled_at ? new Date(body.scheduled_at) : undefined,
        );
    }

    @Post(':id/cancel')
    @Roles(UserRole.USER, UserRole.ADMIN)
    @ApiOperation({ summary: 'Cancel a pending task' })
    @ApiResponse({
        status: 200,
        description: 'Task status changed to CANCELLED and removed from queue',
    })
    cancel(@Request() req: any, @Param('id') id: string) {
        const isAdmin = req.user.role === UserRole.ADMIN;
        return this.tasksService.cancel(id, req.user.userId, isAdmin);
    }

    @Post(':id/reprocess')
    @Roles(UserRole.ADMIN)
    @ApiOperation({ summary: 'Reprocess a FAILED task (ADMIN only)' })
    @ApiResponse({
        status: 200,
        description: 'Task status changed to PENDING and re-enqueued',
    })
    reprocess(@Param('id') id: string) {
        return this.tasksService.reprocess(id);
    }

    @Get()
    @Roles(UserRole.USER, UserRole.ADMIN)
    @ApiOperation({ summary: 'List tasks with optional filters' })
    @ApiQuery({ name: 'status', required: false })
    @ApiQuery({ name: 'type', required: false })
    @ApiQuery({
        name: 'startDate',
        required: false,
        description: 'ISO Date string',
    })
    @ApiQuery({
        name: 'endDate',
        required: false,
        description: 'ISO Date string',
    })
    @ApiQuery({ name: 'page', required: false, type: Number })
    @ApiQuery({ name: 'limit', required: false, type: Number })
    findAll(@Request() req: any, @Query() query: any) {
        const isAdmin = req.user.role === UserRole.ADMIN;
        return this.tasksService.findAll(req.user.userId, isAdmin, query);
    }

}
