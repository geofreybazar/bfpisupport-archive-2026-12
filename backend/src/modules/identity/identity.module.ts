import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AccountMailer } from './account-mailer.js';
import { ActorRepository } from './actor.repository.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { IdentityProvider } from './identity-provider.js';
import { LocalIdentityProvider } from './local-identity.provider.js';
import { MfaService } from './mfa.service.js';
import { PasswordResetService } from './password-reset.service.js';
import { PasswordTokenService } from './password-token.service.js';
import { SessionRepository } from './session.repository.js';
import { SessionService } from './session.service.js';

@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    ActorRepository,
    AuthService,
    SessionRepository,
    SessionService,
    PasswordTokenService,
    PasswordResetService,
    MfaService,
    AccountMailer,
    { provide: IdentityProvider, useClass: LocalIdentityProvider },
  ],
  exports: [
    AccountMailer,
    ActorRepository,
    IdentityProvider,
    PasswordTokenService,
    SessionRepository,
    SessionService,
    JwtModule,
  ],
})
export class IdentityModule {}
