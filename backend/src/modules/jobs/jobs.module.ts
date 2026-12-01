import { Global, Module } from '@nestjs/common';
import { JobRunner } from './job-runner.js';

// Feature modules inject JobRunner and register their jobs in onModuleInit (auto-close, outbox, …).
@Global()
@Module({ providers: [JobRunner], exports: [JobRunner] })
export class JobsModule {}
