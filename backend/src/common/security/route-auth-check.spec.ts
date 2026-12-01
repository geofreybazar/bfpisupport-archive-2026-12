import { Controller, Get, Module, Post } from '@nestjs/common';
import { DiscoveryModule, DiscoveryService, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { Public, RequirePermission } from '../decorators/auth.decorators.js';
import { assertRoutesDeclareAuth, collectRouteAuth } from './route-auth-check.js';

@Controller('ok')
class DeclaredController {
  @Public()
  @Get('health')
  health() {}

  @RequirePermission('ticket.create')
  @Post()
  create() {}
}

@RequirePermission('audit.read')
@Controller('class-level')
class ClassLevelController {
  @Get()
  list() {}
}

@Controller('bad')
class UndeclaredController {
  @Get()
  leak() {}
}

async function routesOf(...controllers: (new () => object)[]) {
  @Module({ imports: [DiscoveryModule], controllers })
  class M {}
  const app = await Test.createTestingModule({ imports: [M] }).compile();
  return collectRouteAuth(app.get(DiscoveryService), app.get(Reflector));
}

describe('route auth check', () => {
  it('accepts handler-level and class-level declarations', async () => {
    const routes = await routesOf(DeclaredController, ClassLevelController);
    expect(routes).toHaveLength(3);
    expect(() => assertRoutesDeclareAuth(routes)).not.toThrow();
  });

  it('fails when any route has no declaration', async () => {
    const routes = await routesOf(DeclaredController, UndeclaredController);
    expect(() => assertRoutesDeclareAuth(routes)).toThrow(/GET bad/);
  });
});
