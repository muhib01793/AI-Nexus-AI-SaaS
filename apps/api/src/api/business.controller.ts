import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Headers, NotFoundException, Optional, Param, Patch, Post, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { Request, Response as ExpressResponse } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TenantGuard } from '../auth/tenant.guard';
import { AiClient } from './ai.client';
import { containsSensitiveData, MemoryService } from './memory.service';

class CreateTicketDto { @ApiProperty({ minLength: 2, maxLength: 200 }) @IsString() @Length(2, 200) subject!: string; @ApiProperty({ minLength: 5, maxLength: 10000 }) @IsString() @Length(5, 10000) description!: string; @ApiPropertyOptional({ enum: ['LOW','NORMAL','HIGH','URGENT'] }) @IsOptional() @IsIn(['LOW','NORMAL','HIGH','URGENT']) priority?: 'LOW'|'NORMAL'|'HIGH'|'URGENT'; }
class CreateCustomerDto { @ApiProperty({ minLength: 2, maxLength: 160 }) @IsString() @Length(2, 160) name!: string; @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 254) email?: string; @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 160) company?: string; }
class CreateLeadDto { @ApiProperty({ minLength: 2, maxLength: 160 }) @IsString() @Length(2, 160) name!: string; @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 254) email?: string; @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 160) company?: string; }
class AskDto { @ApiProperty({ minLength: 1, maxLength: 8000 }) @IsString() @Length(1, 8000) question!: string; @ApiPropertyOptional() @IsOptional() @IsString() conversationId?: string; }
class VoiceSessionDto { @ApiPropertyOptional() @IsOptional() @IsString() conversationId?: string; }
class VoiceTranscriptDto { @ApiProperty({ enum: ['user', 'assistant'] }) @IsIn(['user', 'assistant']) role!: 'user' | 'assistant'; @ApiProperty({ minLength: 1, maxLength: 8000 }) @IsString() @Length(1, 8000) content!: string; }
class VoiceKnowledgeDto { @ApiProperty({ minLength: 1, maxLength: 2000 }) @IsString() @Length(1, 2000) query!: string; }
class VoiceEndDto { @ApiProperty() @IsString() @Length(1, 256) interactionId!: string; @ApiProperty() @IsString() @Length(20, 512) authToken!: string; }
class CreateWorkflowDto { @ApiProperty({ minLength: 2, maxLength: 120 }) @IsString() @Length(2, 120) name!: string; @ApiProperty({ minLength: 2, maxLength: 80 }) @IsString() @Length(2, 80) trigger!: string; }
class UpdateProfileDto { @ApiProperty({ minLength: 1, maxLength: 120 }) @IsString() @Length(1, 120) name!: string; }
class CreateMemoryDto { @ApiProperty({ minLength: 2, maxLength: 500 }) @IsString() @Length(2, 500) content!: string; @ApiPropertyOptional({ enum: ['identity', 'preference', 'project', 'general'] }) @IsOptional() @IsIn(['identity', 'preference', 'project', 'general']) category?: 'identity' | 'preference' | 'project' | 'general'; }
class UpdateMemoryDto { @ApiProperty({ minLength: 2, maxLength: 500 }) @IsString() @Length(2, 500) content!: string; @ApiPropertyOptional({ enum: ['identity', 'preference', 'project', 'general'] }) @IsOptional() @IsIn(['identity', 'preference', 'project', 'general']) category?: 'identity' | 'preference' | 'project' | 'general'; }
class RenameConversationDto { @ApiProperty({ minLength: 1, maxLength: 120 }) @IsString() @Length(1, 120) title!: string; }
type Ctx = Request & { user: { sub: string }; organizationId: string; membershipRole: string };
type UploadFile = { buffer: Buffer; mimetype: string; originalname: string };

function makeConversationTitle(question: string): string {
  const cleaned = question.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'AI Assistant';
  return cleaned.length > 60 ? `${cleaned.slice(0, 57)}…` : cleaned;
}

@Controller()
@ApiTags('business')
@UseGuards(JwtAuthGuard, TenantGuard)
export class BusinessController {
  constructor(private db: PrismaService, private ai: AiClient, @InjectQueue('workflow-execution') private queue: Queue, @Optional() private memory?: MemoryService) {}
  @Get('me') async me(@Req() req: Ctx) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: req.user.sub }, select: { id: true, name: true, email: true } });
    return { user, organizationId: req.organizationId, role: req.membershipRole };
  }
  @Patch('me') async updateProfile(@Req() req: Ctx, @Body() dto: UpdateProfileDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Name cannot be empty');
    const user = await this.db.user.update({ where: { id: req.user.sub }, data: { name }, select: { id: true, name: true, email: true } });
    await this.db.auditEvent.create({ data: { organizationId: req.organizationId, actorId: req.user.sub, action: 'profile.updated', entityType: 'User', entityId: req.user.sub } });
    return { user };
  }
  @Get('memories') memories(@Req() req: Ctx) {
    return this.db.userMemory.findMany({ where: { userId: req.user.sub, organizationId: req.organizationId }, orderBy: { updatedAt: 'desc' }, take: 50 });
  }
  @Post('memories') async createMemory(@Req() req: Ctx, @Body() dto: CreateMemoryDto) {
    const content = dto.content.trim();
    if (!content) throw new BadRequestException('Memory content is required');
    if (containsSensitiveData(content)) throw new BadRequestException('Sensitive credentials or secrets cannot be stored in memory');
    return this.db.userMemory.create({
      data: { userId: req.user.sub, organizationId: req.organizationId, category: dto.category ?? 'general', content, source: 'manual' },
    });
  }
  @Patch('memories/:id') async updateMemory(@Req() req: Ctx, @Param('id') id: string, @Body() dto: UpdateMemoryDto) {
    const content = dto.content.trim();
    if (!content) throw new BadRequestException('Memory content is required');
    if (containsSensitiveData(content)) throw new BadRequestException('Sensitive credentials or secrets cannot be stored in memory');
    const updated = await this.db.userMemory.updateMany({
      where: { id, userId: req.user.sub, organizationId: req.organizationId },
      data: { content, ...(dto.category ? { category: dto.category } : {}) },
    });
    if (!updated.count) throw new NotFoundException('Memory not found');
    return this.db.userMemory.findFirstOrThrow({ where: { id, userId: req.user.sub, organizationId: req.organizationId } });
  }
  @Delete('memories/:id') async deleteMemory(@Req() req: Ctx, @Param('id') id: string) {
    const deleted = await this.db.userMemory.deleteMany({ where: { id, userId: req.user.sub, organizationId: req.organizationId } });
    if (!deleted.count) throw new NotFoundException('Memory not found');
    return { deleted: true };
  }
  @Get('organizations') organizations(@Req() req: Ctx) { return this.db.membership.findMany({ where: { userId: req.user.sub }, include: { organization: { select: { id: true, name: true, slug: true } } } }); }
  @Get('dashboard') async dashboard(@Req() req: Ctx) {
    const [leads, tickets, customers, resolved] = await Promise.all([
      this.db.lead.count({ where: { organizationId: req.organizationId } }),
      this.db.ticket.count({ where: { organizationId: req.organizationId, status: { in: ['OPEN','IN_PROGRESS','WAITING'] } } }),
      this.db.customer.count({ where: { organizationId: req.organizationId } }),
      this.db.ticket.count({ where: { organizationId: req.organizationId, status: { in: ['RESOLVED','CLOSED'] } } }),
    ]);
    return { leads, openTickets: tickets, customers, resolvedTickets: resolved, generatedAt: new Date().toISOString() };
  }
  @Get('tickets') tickets(@Req() req: Ctx) { return this.db.ticket.findMany({ where: { organizationId: req.organizationId }, orderBy: { createdAt: 'desc' }, take: 100 }); }
  @Post('tickets') async createTicket(@Req() req: Ctx, @Body() dto: CreateTicketDto) {
    const ticket = await this.db.ticket.create({ data: { organizationId: req.organizationId, subject: dto.subject, description: dto.description, priority: dto.priority ?? 'NORMAL' } });
    await this.db.auditEvent.create({ data: { organizationId: req.organizationId, actorId: req.user.sub, action: 'ticket.created', entityType: 'Ticket', entityId: ticket.id } });
    return ticket;
  }
  @Get('customers') customers(@Req() req: Ctx) { return this.db.customer.findMany({ where: { organizationId: req.organizationId }, orderBy: { createdAt: 'desc' }, take: 100 }); }
  @Post('customers') createCustomer(@Req() req: Ctx, @Body() dto: CreateCustomerDto) {
    return this.db.customer.create({ data: { organizationId: req.organizationId, name: dto.name, email: dto.email?.toLowerCase(), company: dto.company } });
  }
  @Get('leads') leads(@Req() req: Ctx) { return this.db.lead.findMany({ where: { organizationId: req.organizationId }, orderBy: { createdAt: 'desc' }, take: 100 }); }
  @Post('leads') createLead(@Req() req: Ctx, @Body() dto: CreateLeadDto) {
    return this.db.lead.create({ data: { organizationId: req.organizationId, name: dto.name, email: dto.email?.toLowerCase(), company: dto.company } });
  }
  @Get('analytics') async analytics(@Req() req: Ctx) {
    const [leadCount, ticketGroups, leadsByStatus, aiMessages, agentGroups] = await Promise.all([
      this.db.lead.count({ where: { organizationId: req.organizationId } }),
      this.db.ticket.groupBy({ by: ['status'], where: { organizationId: req.organizationId }, _count: { _all: true } }),
      this.db.lead.groupBy({ by: ['status'], where: { organizationId: req.organizationId }, _count: { _all: true } }),
      this.db.message.count({ where: { role: 'assistant', conversation: { organizationId: req.organizationId } } }),
      this.db.agentApproval.groupBy({ by: ['status'], where: { organizationId: req.organizationId }, _count: { _all: true } }),
    ]);
    return { leads: { total: leadCount, byStatus: leadsByStatus.map(x => ({ status: x.status, count: x._count._all })) }, tickets: ticketGroups.map(x => ({ status: x.status, count: x._count._all })), ai: { assistantResponses: aiMessages }, agent: agentGroups.map(x => ({ status: x.status, count: x._count._all })), unavailable: ['lead conversion rate requires conversion events', 'customer satisfaction requires survey data', 'model performance is unavailable without business labels'], generatedAt: new Date().toISOString() };
  }
  @Get('knowledge') knowledge(@Req() req: Ctx) { return this.db.knowledgeDocument.findMany({ where: { organizationId: req.organizationId }, select: { id: true, fileName: true, mimeType: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' } }); }
  @Post('knowledge/upload') @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } })) upload(@Req() req: Ctx, @UploadedFile() file?: UploadFile) {
    if (!['OWNER','ADMIN','AGENT'].includes(req.membershipRole)) throw new ForbiddenException('Knowledge editor role required');
    if (!file) throw new BadRequestException('A file is required');
    return this.ai.upload(req.organizationId, file);
  }
  @Post('knowledge/:id/reindex') async reindex(@Req() req: Ctx, @Param('id') id: string) {
    if (!['OWNER','ADMIN','AGENT'].includes(req.membershipRole)) throw new ForbiddenException('Knowledge editor role required');
    const document = await this.db.knowledgeDocument.findFirst({ where: { id, organizationId: req.organizationId } });
    if (!document) throw new NotFoundException('Document not found');
    return this.ai.get(`/v1/knowledge/${id}/reindex?organization_id=${encodeURIComponent(req.organizationId)}`);
  }
  @Delete('knowledge/:id') async deleteDocument(@Req() req: Ctx, @Param('id') id: string) {
    if (!['OWNER','ADMIN'].includes(req.membershipRole)) throw new ForbiddenException('Administrator role required');
    const deleted = await this.db.knowledgeDocument.deleteMany({ where: { id, organizationId: req.organizationId } });
    if (!deleted.count) throw new NotFoundException('Document not found');
    await this.db.auditEvent.create({ data: { organizationId: req.organizationId, actorId: req.user.sub, action: 'knowledge.deleted', entityType: 'KnowledgeDocument', entityId: id } });
    return { deleted: true };
  }
  @Post('assistant/ask') async ask(@Req() req: Ctx, @Body() dto: AskDto, @Headers('accept') accept: string | undefined, @Res({ passthrough: true }) res: ExpressResponse) {
    const userId = req.user?.sub;
    const conversation = dto.conversationId
      ? await this.db.conversation.findFirst({ where: { id: dto.conversationId, organizationId: req.organizationId, ...(userId ? { OR: [{ userId }, { userId: null }] } : {}) } })
      : await this.db.conversation.create({ data: { organizationId: req.organizationId, ...(userId ? { userId } : {}), title: makeConversationTitle(dto.question) } });
    if (!conversation) throw new NotFoundException('Conversation not found for this organization');
    const [history, memoryContext] = await Promise.all([
      this.db.message.findMany({ where: { conversationId: conversation.id }, orderBy: { createdAt: 'asc' }, take: 20 }),
      userId && this.memory ? this.memory.loadContext(userId, req.organizationId) : Promise.resolve({} as { userName?: string; memories?: string[] }),
    ]);
    const payload = {
      organization_id: req.organizationId,
      question: dto.question,
      history: history.map(m => ({ role: m.role, content: m.content })),
      ...(memoryContext.userName ? { user_name: memoryContext.userName } : {}),
      ...(memoryContext.memories?.length ? { memories: memoryContext.memories } : {}),
    };
    if (accept?.includes('text/event-stream')) {
      const abort = new AbortController();
      const onClose = () => { if (!res.writableEnded) abort.abort(); };
      res.on('close', onClose);
      res.status(200).set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.flushHeaders();
      let answerText = '';
      let sources: object[] = [];
      let completed = false;
      try {
        res.write(`data: ${JSON.stringify({ type: 'start', conversationId: conversation.id })}\n\n`);
        for await (const event of this.ai.askStream(payload, abort.signal)) {
          if (abort.signal.aborted) break;
          if (event.type === 'delta' && typeof event.text === 'string') answerText += event.text;
          if (event.type === 'meta' && Array.isArray(event.sources)) sources = event.sources;
          if (event.type === 'error') {
            res.write(`data: ${JSON.stringify({ ...event, conversationId: conversation.id })}\n\n`);
            break;
          }
          if (event.type === 'done') completed = true;
          res.write(`data: ${JSON.stringify({ ...event, conversationId: conversation.id })}\n\n`);
        }
        if (completed && !abort.signal.aborted) {
          await this.db.$transaction([
            this.db.message.create({ data: { conversationId: conversation.id, role: 'user', content: dto.question } }),
            this.db.message.create({ data: { conversationId: conversation.id, role: 'assistant', content: answerText, sources } }),
            this.db.conversation.update({
              where: { id: conversation.id },
              data: {
                updatedAt: new Date(),
                ...(conversation.title === 'AI Assistant' ? { title: makeConversationTitle(dto.question) } : {}),
                ...(userId && !conversation.userId ? { userId } : {}),
              },
            }),
          ]);
          if (userId && this.memory) {
            await this.memory.recordFromMessage(userId, req.organizationId, dto.question).catch(() => undefined);
          }
        }
      } catch (cause) {
        if (!abort.signal.aborted && !res.writableEnded) {
          const message = cause instanceof Error && cause.message.length < 250 ? cause.message : 'Assistant provider is temporarily unavailable. Please retry.';
          res.write(`data: ${JSON.stringify({ type: 'error', message, conversationId: conversation.id })}\n\n`);
        }
      } finally {
        res.off('close', onClose);
        if (!res.writableEnded) res.end();
      }
      return;
    }
    const answer = await this.ai.ask(payload);
    const output = answer as { answer?: string; sources?: object[] };
    await this.db.$transaction([
      this.db.message.create({ data: { conversationId: conversation.id, role: 'user', content: dto.question } }),
      this.db.message.create({ data: { conversationId: conversation.id, role: 'assistant', content: output.answer ?? '', sources: output.sources ?? [] } }),
      this.db.conversation.update({
        where: { id: conversation.id },
        data: {
          updatedAt: new Date(),
          ...(conversation.title === 'AI Assistant' ? { title: makeConversationTitle(dto.question) } : {}),
          ...(userId && !conversation.userId ? { userId } : {}),
        },
      }),
    ]);
    if (userId && this.memory) {
      await this.memory.recordFromMessage(userId, req.organizationId, dto.question).catch(() => undefined);
    }
    return { conversationId: conversation.id, ...output };
  }
  @Get('assistant/conversations') conversations(@Req() req: Ctx, @Query('q') q?: string) {
    const query = q?.trim();
    return this.db.conversation.findMany({
      where: {
        organizationId: req.organizationId,
        userId: req.user.sub,
        ...(query ? {
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { messages: { some: { content: { contains: query, mode: 'insensitive' } } } },
          ],
        } : {}),
      },
      include: { messages: { orderBy: { createdAt: 'asc' }, take: 50 } },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
  }
  @Patch('assistant/conversations/:id') async renameConversation(@Req() req: Ctx, @Param('id') id: string, @Body() dto: RenameConversationDto) {
    const title = dto.title.trim();
    if (!title) throw new BadRequestException('Title cannot be empty');
    const updated = await this.db.conversation.updateMany({
      where: { id, organizationId: req.organizationId, userId: req.user.sub },
      data: { title },
    });
    if (!updated.count) throw new NotFoundException('Conversation not found for this user');
    return { id, title };
  }
  @Delete('assistant/conversations/:id') async deleteConversation(@Req() req: Ctx, @Param('id') id: string) {
    const deleted = await this.db.conversation.deleteMany({
      where: { id, organizationId: req.organizationId, userId: req.user.sub },
    });
    if (!deleted.count) throw new NotFoundException('Conversation not found for this user');
    return { deleted: true };
  }
  @Post('assistant/voice/session') @Throttle({ default: { limit: 5, ttl: 60_000 } }) async createVoiceSession(@Req() req: Ctx, @Body() dto: VoiceSessionDto) {
    const userId = req.user?.sub;
    const conversation = dto.conversationId
      ? await this.db.conversation.findFirst({ where: { id: dto.conversationId, organizationId: req.organizationId, ...(userId ? { OR: [{ userId }, { userId: null }] } : {}) } })
      : await this.db.conversation.create({ data: { organizationId: req.organizationId, ...(userId ? { userId } : {}), title: 'Voice session' } });
    if (!conversation) throw new NotFoundException('Conversation not found for this organization');
    const [history, memoryContext] = await Promise.all([
      this.db.message.findMany({ where: { conversationId: conversation.id }, orderBy: { createdAt: 'asc' }, take: 20 }),
      userId && this.memory ? this.memory.loadContext(userId, req.organizationId) : Promise.resolve({} as { userName?: string; memories?: string[] }),
    ]);
    const live = await this.ai.createVoiceSession(history.slice(-12).map(message => ({ role: message.role as 'user' | 'assistant', content: message.content })), memoryContext);
    return { conversationId: conversation.id, ...live };
  }
  @Post('assistant/voice/:conversationId/knowledge') @Throttle({ default: { limit: 30, ttl: 60_000 } }) async voiceKnowledge(@Req() req: Ctx, @Param('conversationId') conversationId: string, @Body() dto: VoiceKnowledgeDto) {
    const userId = req.user?.sub;
    const conversation = await this.db.conversation.findFirst({ where: { id: conversationId, organizationId: req.organizationId, ...(userId ? { OR: [{ userId }, { userId: null }] } : {}) }, select: { id: true } });
    if (!conversation) throw new NotFoundException('Conversation not found for this organization');
    return this.ai.searchVoiceKnowledge(req.organizationId, dto.query);
  }
  @Post('assistant/voice/:conversationId/transcript') @Throttle({ default: { limit: 120, ttl: 60_000 } }) async saveVoiceTranscript(@Req() req: Ctx, @Param('conversationId') conversationId: string, @Body() dto: VoiceTranscriptDto) {
    const userId = req.user?.sub;
    const conversation = await this.db.conversation.findFirst({ where: { id: conversationId, organizationId: req.organizationId, ...(userId ? { OR: [{ userId }, { userId: null }] } : {}) }, select: { id: true } });
    if (!conversation) throw new NotFoundException('Conversation not found for this organization');
    const message = await this.db.message.create({ data: { conversationId, role: dto.role, content: dto.content.trim() } });
    if (dto.role === 'user' && userId && this.memory) {
      await this.memory.recordFromMessage(userId, req.organizationId, dto.content).catch(() => undefined);
    }
    return { id: message.id, saved: true };
  }
  @Post('assistant/voice/:conversationId/end') @Throttle({ default: { limit: 10, ttl: 60_000 } }) async endVoiceSession(@Req() req: Ctx, @Param('conversationId') conversationId: string, @Body() dto: VoiceEndDto) {
    const userId = req.user?.sub;
    const conversation = await this.db.conversation.findFirst({ where: { id: conversationId, organizationId: req.organizationId, ...(userId ? { OR: [{ userId }, { userId: null }] } : {}) }, select: { id: true } });
    if (!conversation) throw new NotFoundException('Conversation not found for this organization');
    return this.ai.endVoiceSession(dto.interactionId, dto.authToken);
  }
  @Post('agent/tickets/:id/recommend') async recommend(@Req() req: Ctx, @Param('id') id: string) {
    const ticket = await this.db.ticket.findFirst({ where: { id, organizationId: req.organizationId } });
    if (!ticket) throw new NotFoundException('Ticket not found');
    const recommendation = await this.ai.ask({ organization_id: req.organizationId, question: 'Classify this support request and draft a customer response. Do not execute any action.', additional_context: [`Ticket subject: ${ticket.subject}\nTicket description: ${ticket.description}`], include_knowledge: true });
    const text = `${ticket.subject} ${ticket.description}`.toLowerCase();
    const recommendedPriority = /security incident|data breach|service outage|cannot access|system down/.test(text) ? 'URGENT' : /blocked|payment failure|major impact/.test(text) ? 'HIGH' : ticket.priority;
    const approval = await this.db.agentApproval.create({ data: { organizationId: req.organizationId, ticketId: ticket.id, requestedBy: req.user.sub, action: 'set_ticket_priority', input: { recommendedPriority, recommendation } } });
    await this.db.auditEvent.create({ data: { organizationId: req.organizationId, actorId: req.user.sub, action: 'agent.draft_created', entityType: 'AgentApproval', entityId: approval.id } });
    return { approval, recommendation };
  }
  @Get('agent/approvals') approvals(@Req() req: Ctx) { return this.db.agentApproval.findMany({ where: { organizationId: req.organizationId }, orderBy: { createdAt: 'desc' }, take: 100 }); }
  @Post('agent/approvals/:id/approve') async approve(@Req() req: Ctx, @Param('id') id: string) {
    if (!['OWNER','ADMIN'].includes(req.membershipRole)) throw new ForbiddenException('Administrator role required');
    const updated = await this.db.agentApproval.updateMany({ where: { id, organizationId: req.organizationId, status: 'PENDING' }, data: { status: 'APPROVED', decidedBy: req.user.sub, decidedAt: new Date() } });
    if (!updated.count) throw new NotFoundException('Pending approval not found');
    await this.db.auditEvent.create({ data: { organizationId: req.organizationId, actorId: req.user.sub, action: 'agent.approval_approved', entityType: 'AgentApproval', entityId: id } });
    return { id, status: 'APPROVED' };
  }
  @Post('agent/approvals/:id/execute') async executeApproval(@Req() req: Ctx, @Param('id') id: string) {
    if (!['OWNER','ADMIN'].includes(req.membershipRole)) throw new ForbiddenException('Administrator role required');
    return this.db.$transaction(async tx => {
      const approval = await tx.agentApproval.findFirst({ where: { id, organizationId: req.organizationId, status: 'APPROVED' } });
      if (!approval || approval.action !== 'set_ticket_priority' || !approval.ticketId) throw new NotFoundException('Approved supported action not found');
      const payload = approval.input as { recommendedPriority?: string };
      if (!['LOW','NORMAL','HIGH','URGENT'].includes(payload.recommendedPriority ?? '')) throw new BadRequestException('Approved action input is invalid');
      const claimed = await tx.agentApproval.updateMany({ where: { id, organizationId: req.organizationId, status: 'APPROVED' }, data: { status: 'EXECUTED', decidedBy: req.user.sub, decidedAt: new Date() } });
      if (claimed.count !== 1) throw new BadRequestException('Approval was already executed');
      const changed = await tx.ticket.updateMany({ where: { id: approval.ticketId, organizationId: req.organizationId }, data: { priority: payload.recommendedPriority as 'LOW'|'NORMAL'|'HIGH'|'URGENT' } });
      if (changed.count !== 1) throw new NotFoundException('Ticket is not available in this organization');
      await tx.auditEvent.create({ data: { organizationId: req.organizationId, actorId: req.user.sub, action: 'agent.ticket_priority_changed', entityType: 'Ticket', entityId: approval.ticketId, metadata: { priority: payload.recommendedPriority, approvalId: id } } });
      return { approvalId: id, ticketId: approval.ticketId, priority: payload.recommendedPriority, status: 'EXECUTED' };
    });
  }
  @Get('workflows') workflows(@Req() req: Ctx) { return this.db.workflow.findMany({ where: { organizationId: req.organizationId }, include: { runs: { orderBy: { createdAt: 'desc' }, take: 10 } }, orderBy: { createdAt: 'desc' } }); }
  @Post('workflows') createWorkflow(@Req() req: Ctx, @Body() dto: CreateWorkflowDto) {
    if (!['OWNER','ADMIN'].includes(req.membershipRole)) throw new ForbiddenException('Administrator role required');
    return this.db.workflow.create({ data: { organizationId: req.organizationId, name: dto.name, trigger: dto.trigger } });
  }
  @Post('workflows/:id/run') async runWorkflow(@Req() req: Ctx, @Param('id') id: string) {
    const workflow = await this.db.workflow.findFirst({ where: { id, organizationId: req.organizationId, enabled: true } });
    if (!workflow) throw new NotFoundException('Enabled workflow not found');
    const run = await this.db.workflowRun.create({ data: { organizationId: req.organizationId, workflowId: workflow.id, state: 'QUEUED' } });
    try { await this.queue.add('run', { runId: run.id, organizationId: req.organizationId, workflowId: workflow.id }, { attempts: 3, backoff: { type: 'exponential', delay: 1000 }, removeOnComplete: 500, removeOnFail: 1000 }); }
    catch (error) { await this.db.workflowRun.update({ where: { id: run.id }, data: { state: 'FAILED', detail: { reason: 'Queue unavailable' } } }); throw error; }
    await this.db.auditEvent.create({ data: { organizationId: req.organizationId, actorId: req.user.sub, action: 'workflow.queued', entityType: 'WorkflowRun', entityId: run.id } });
    return { runId: run.id, state: 'QUEUED' };
  }
  @Get('ml/benchmark') mlBenchmark() { return this.ai.get('/v1/ml/benchmark'); }
  @Get('admin/team') async team(@Req() req: Ctx) {
    if (!['OWNER','ADMIN'].includes(req.membershipRole)) throw new ForbiddenException('Administrator role required');
    return this.db.membership.findMany({ where: { organizationId: req.organizationId }, include: { user: { select: { id: true, email: true, name: true, active: true } } } });
  }
  @Get('admin/audit') audit(@Req() req: Ctx) {
    if (!['OWNER','ADMIN'].includes(req.membershipRole)) throw new ForbiddenException('Administrator role required');
    return this.db.auditEvent.findMany({ where: { organizationId: req.organizationId }, orderBy: { createdAt: 'desc' }, take: 200 });
  }
}
