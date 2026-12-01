import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  changePasswordInput,
  signInInput,
  type ChangePasswordInput,
  type SignInInput,
} from '@isupport/shared';
import type { Request, Response } from 'express';
import {
  AllowPendingPasswordChange,
  Authenticated,
  CurrentUser,
  Public,
} from '../../common/decorators/auth.decorators.js';
import type { Actor } from '../../common/security/actor.js';
import { AuthService } from './auth.service.js';
import { SessionService } from './session.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  /** Issues the CSRF cookie a client needs before its first state-changing request. */
  @Public()
  @Get('csrf')
  @HttpCode(204)
  csrf(@Res({ passthrough: true }) res: Response): void {
    this.sessions.setCsrfCookie(res);
  }

  // 10 attempts per minute per IP, on top of the per-account lockout (R-06).
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('sign-in')
  @HttpCode(204)
  signIn(
    @Body({ schema: signInInput }) body: SignInInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    return this.auth.signIn(body, req, res);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(204)
  refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    return this.sessions.refresh(res, req.cookies?.['refresh_token'], req.get('user-agent'));
  }

  @Public()
  @Post('sign-out')
  @HttpCode(204)
  signOut(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    return this.sessions.end(res, req.cookies?.['refresh_token']);
  }

  @Authenticated()
  @AllowPendingPasswordChange()
  @Get('me')
  me(@CurrentUser() actor: Actor) {
    return this.auth.me(actor);
  }

  @Authenticated()
  @AllowPendingPasswordChange()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('change-password')
  @HttpCode(204)
  changePassword(
    @CurrentUser() actor: Actor,
    @Body({ schema: changePasswordInput }) body: ChangePasswordInput,
    @Req() req: Request,
  ): Promise<void> {
    return this.auth.changePassword(actor, body, req);
  }
}
