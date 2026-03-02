import { Controller, Get, UseGuards } from '@nestjs/common';
import { AppService } from './app.service';
import { TasksService } from './tasks/tasks.service';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from './auth/guards/roles.guard';
import { Roles } from './auth/decorators/roles.decorator';
import { UserRole } from './users/user.entity';

@ApiTags('Root & Metrics')
@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly tasksService: TasksService,
  ) { }

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('metrics')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get global task statistics (ADMIN only)' })
  @ApiResponse({
    status: 200,
    description: 'Returns aggregate statuses, count, and avg time',
  })
  @ApiResponse({ status: 403, description: 'Forbidden: Requires ADMIN role' })
  getMetrics() {
    return this.tasksService.getMetrics();
  }
}
