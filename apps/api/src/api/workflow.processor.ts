import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';

@Processor('workflow-execution')
export class WorkflowProcessor extends WorkerHost {
  constructor(private db: PrismaService) { super(); }
  async process(job: Job<{ runId: string; organizationId: string; workflowId: string }>) {
    const run = await this.db.workflowRun.findFirst({ where: { id: job.data.runId, organizationId: job.data.organizationId, workflowId: job.data.workflowId } });
    if (!run) throw new Error('Workflow run not found in organization');
    await this.db.workflowRun.update({ where: { id: run.id }, data: { state: 'COMPLETED', detail: { result: 'Execution record processed; no external action was configured', jobId: String(job.id) } } });
    return { runId: run.id, state: 'COMPLETED' };
  }
}
