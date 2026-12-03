import { Body, Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import {
  assignInput,
  redactionInput,
  type RedactionInput,
  awaitRequesterInput,
  escalateInput,
  reassignInput,
  resolveInput,
  reopenInput,
  type ReopenInput,
  versionOnlyInput,
  type AwaitRequesterInput,
  type EscalateInput,
  type ReassignInput,
  type ResolveInput,
  bulkAssignInput,
  bulkRejectInput,
  linkInput,
  reclassifyInput,
  rejectInput,
  setPriorityInput,
  type AssignInput,
  type BulkAssignInput,
  type BulkRejectInput,
  type LinkInput,
  type ReclassifyInput,
  type RejectInput,
  type SetPriorityInput,
} from '@isupport/shared';
import type { Request } from 'express';
import { CurrentUser, RequirePermission } from '../../common/decorators/auth.decorators.js';
import type { Actor } from '../../common/security/actor.js';
import { auditContext } from '../../common/security/audit-context.js';
import { RedactionService } from './redaction.service.js';
import { WorkflowService } from './workflow.service.js';

// Layer 1 is the permission here; visibility (404) and relation/transition (403/409) are in the service.
@Controller('tickets')
export class WorkflowController {
  constructor(
    private readonly workflow: WorkflowService,
    private readonly redaction: RedactionService,
  ) {}

  @RequirePermission('content.redact')
  @Post(':ref/redactions')
  @HttpCode(200)
  redact(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: redactionInput }) body: RedactionInput,
  ) {
    return this.redaction.redact(actor, auditContext(req, actor), ref, body);
  }

  @RequirePermission('ticket.assign')
  @Post(':ref/actions/assign')
  @HttpCode(200)
  assign(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: assignInput }) body: AssignInput,
  ) {
    return this.workflow.assign(actor, auditContext(req, actor), ref, body);
  }

  @RequirePermission('ticket.assign')
  @Get(':ref/assignable')
  assignable(@CurrentUser() actor: Actor, @Param('ref') ref: string) {
    return this.workflow.assignable(actor, ref);
  }

  // ── Working a ticket (US3) ──
  @RequirePermission('ticket.work')
  @Post(':ref/actions/start')
  @HttpCode(200)
  start(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: versionOnlyInput }) body: { expectedVersion: number },
  ) {
    return this.workflow.start(actor, auditContext(req, actor), ref, body.expectedVersion);
  }

  @RequirePermission('ticket.work')
  @Post(':ref/actions/await-requester')
  @HttpCode(200)
  awaitRequester(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: awaitRequesterInput }) body: AwaitRequesterInput,
  ) {
    return this.workflow.awaitRequester(actor, auditContext(req, actor), ref, body);
  }

  @RequirePermission('ticket.work')
  @Post(':ref/actions/resume')
  @HttpCode(200)
  resume(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: versionOnlyInput }) body: { expectedVersion: number },
  ) {
    return this.workflow.resume(actor, auditContext(req, actor), ref, body.expectedVersion);
  }

  @RequirePermission('ticket.work')
  @Post(':ref/actions/resolve')
  @HttpCode(200)
  resolve(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: resolveInput }) body: ResolveInput,
  ) {
    return this.workflow.resolve(actor, auditContext(req, actor), ref, body);
  }

  @RequirePermission('ticket.assign')
  @Post(':ref/actions/reassign')
  @HttpCode(200)
  reassign(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: reassignInput }) body: ReassignInput,
  ) {
    return this.workflow.reassign(actor, auditContext(req, actor), ref, body);
  }

  @RequirePermission('ticket.escalate')
  @Post(':ref/actions/escalate')
  @HttpCode(200)
  escalate(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: escalateInput }) body: EscalateInput,
  ) {
    return this.workflow.escalate(actor, auditContext(req, actor), ref, body);
  }

  // ── Requester: confirm or reopen (relation is checked in the service) ──
  @RequirePermission('ticket.read.own')
  @Post(':ref/actions/confirm')
  @HttpCode(200)
  confirm(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: versionOnlyInput }) body: { expectedVersion: number },
  ) {
    return this.workflow.confirm(actor, auditContext(req, actor), ref, body.expectedVersion);
  }

  @RequirePermission('ticket.read.own')
  @Post(':ref/actions/reopen')
  @HttpCode(200)
  reopen(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: reopenInput }) body: ReopenInput,
  ) {
    return this.workflow.reopen(actor, auditContext(req, actor), ref, body);
  }

  @RequirePermission('ticket.set-priority')
  @Post(':ref/actions/set-priority')
  @HttpCode(200)
  setPriority(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: setPriorityInput }) body: SetPriorityInput,
  ) {
    return this.workflow.setPriority(actor, auditContext(req, actor), ref, body);
  }

  @RequirePermission('ticket.triage')
  @Post(':ref/actions/reclassify')
  @HttpCode(200)
  reclassify(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: reclassifyInput }) body: ReclassifyInput,
  ) {
    return this.workflow.reclassify(actor, auditContext(req, actor), ref, body);
  }

  @RequirePermission('ticket.triage')
  @Post(':ref/actions/reject')
  @HttpCode(200)
  reject(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: rejectInput }) body: RejectInput,
  ) {
    return this.workflow.reject(actor, auditContext(req, actor), ref, body);
  }

  @RequirePermission('ticket.triage')
  @Post(':ref/links')
  link(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('ref') ref: string,
    @Body({ schema: linkInput }) body: LinkInput,
  ) {
    return this.workflow.link(actor, auditContext(req, actor), ref, body);
  }

  @RequirePermission('ticket.triage')
  @Post('bulk/reject')
  @HttpCode(200)
  bulkReject(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Body({ schema: bulkRejectInput }) body: BulkRejectInput,
  ) {
    return this.workflow.bulkReject(actor, auditContext(req, actor), body);
  }

  @RequirePermission('ticket.triage')
  @Post('bulk/assign')
  @HttpCode(200)
  bulkAssign(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Body({ schema: bulkAssignInput }) body: BulkAssignInput,
  ) {
    return this.workflow.bulkAssign(actor, auditContext(req, actor), body);
  }
}
