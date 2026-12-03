import { Controller, Get, Query } from '@nestjs/common';
import { managementDashboardQuery, type ManagementDashboardQuery } from '@isupport/shared';
import { CurrentUser, RequirePermission } from '../../common/decorators/auth.decorators.js';
import type { Actor } from '../../common/security/actor.js';
import { DashboardsService } from './dashboards.service.js';

/** contracts/rest-api.md § Dashboards (FR-050, US8). Read only. */
@Controller('dashboards')
export class DashboardsController {
  constructor(private readonly dashboards: DashboardsService) {}

  @RequirePermission('ticket.read.own')
  @Get('requester')
  requester(@CurrentUser() actor: Actor) {
    return this.dashboards.requester(actor);
  }

  @RequirePermission('dashboard.agent')
  @Get('agent')
  agent(@CurrentUser() actor: Actor) {
    return this.dashboards.agent(actor);
  }

  @RequirePermission('dashboard.lead')
  @Get('team-lead')
  teamLead(@CurrentUser() actor: Actor) {
    return this.dashboards.teamLead(actor);
  }

  @RequirePermission('dashboard.triage')
  @Get('triage')
  triage(@CurrentUser() actor: Actor) {
    return this.dashboards.triage(actor);
  }

  @RequirePermission('dashboard.management')
  @Get('management')
  management(
    @CurrentUser() actor: Actor,
    @Query({ schema: managementDashboardQuery }) q: ManagementDashboardQuery,
  ) {
    return this.dashboards.management(actor, q);
  }
}
