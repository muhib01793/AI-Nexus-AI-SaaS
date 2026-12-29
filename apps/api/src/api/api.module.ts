import { Module } from '@nestjs/common';
import { AiClient } from './ai.client';
import { BusinessController } from './business.controller';
import { TenantGuard } from '../auth/tenant.guard';
import { BullModule } from '@nestjs/bullmq';
import { WorkflowProcessor } from './workflow.processor';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MemoryService } from './memory.service';
@Module({ imports: [AuthModule, BullModule.registerQueue({ name: 'workflow-execution' })], controllers: [BusinessController], providers: [AiClient, MemoryService, JwtAuthGuard, TenantGuard, WorkflowProcessor] })
export class ApiModule {}
