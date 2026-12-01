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
  AllowDuringAccountSetup,
  Authenticated,
  CurrentUser,
  Public,
} from '../../common/decorators/auth.decorators.js';
import type { Actor } from '../../common/security/actor.js';
import { AuthService } from './auth.service.js';
import { MfaService } from './mfa.service.js';
import { PasswordResetService } from './password-reset.service.js';
import { SessionService } from './session.service.js';
import { z } from 'zod';

const forgotInput = z.strictObject({ email: z.email().max(254) });
const resetInput = z.strictObject({
  token: z.string().min(20).max(100),
  newPassword: z.string().max(128),
});
const mfaVerifyInput = z.strictObject({
  challengeId: z.string().min(10).max(2000),
  code: z.string().trim().min(6).max(20),
});
const mfaActivateInput = z.strictObject({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code'),
});

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly mfa: MfaService,
    private readonly resets: PasswordResetService,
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
  @HttpCode(200)
  signIn(
    @Body({ schema: signInInput }) body: SignInInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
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
  @AllowDuringAccountSetup()
  @Get('me')
  me(@CurrentUser() actor: Actor) {
    return this.auth.me(actor);
  }

  @Authenticated()
  @AllowDuringAccountSetup()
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

  // Reset: 10 per 15 minutes per IP, plus 3 per account inside the service (R-06).
  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  @Post('forgot-password')
  @HttpCode(202)
  async forgotPassword(
    @Body({ schema: forgotInput }) body: z.infer<typeof forgotInput>,
    @Req() req: Request,
  ) {
    await this.resets.requestReset(body.email, req);
    return { message: 'If an account exists for that email, we have sent a link.' };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  @Post('reset-password')
  @HttpCode(204)
  resetPassword(
    @Body({ schema: resetInput }) body: z.infer<typeof resetInput>,
    @Req() req: Request,
  ): Promise<void> {
    return this.resets.reset(body.token, body.newPassword, req);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('mfa/verify')
  @HttpCode(204)
  mfaVerify(
    @Body({ schema: mfaVerifyInput }) body: z.infer<typeof mfaVerifyInput>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    return this.mfa.verifyChallenge(body.challengeId, body.code, req, res);
  }

  @Authenticated()
  @AllowDuringAccountSetup()
  @Post('mfa/enroll')
  @HttpCode(200)
  mfaEnroll(@CurrentUser() actor: Actor) {
    return this.mfa.enroll(actor);
  }

  @Authenticated()
  @AllowDuringAccountSetup()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('mfa/activate')
  @HttpCode(200)
  mfaActivate(
    @CurrentUser() actor: Actor,
    @Body({ schema: mfaActivateInput }) body: z.infer<typeof mfaActivateInput>,
    @Req() req: Request,
  ) {
    return this.mfa.activate(actor, body.code, req);
  }
}
