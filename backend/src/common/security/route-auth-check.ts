import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import type { DiscoveryService, Reflector } from '@nestjs/core';
import {
  IS_AUTHENTICATED,
  IS_PUBLIC,
  REQUIRED_PERMISSIONS,
} from '../decorators/auth.decorators.js';

export interface RouteAuth {
  route: string;
  declared: boolean;
}

/** Lists every HTTP handler and whether it declares @Public or @RequirePermission. */
export function collectRouteAuth(discovery: DiscoveryService, reflector: Reflector): RouteAuth[] {
  const routes: RouteAuth[] = [];
  for (const wrapper of discovery.getControllers()) {
    const { instance, metatype } = wrapper;
    if (!instance || !metatype) continue;
    const prototype = Object.getPrototypeOf(instance) as Record<string, unknown>;
    for (const name of Object.getOwnPropertyNames(prototype)) {
      const handler = prototype[name];
      if (name === 'constructor' || typeof handler !== 'function') continue;
      const method = reflector.get<RequestMethod | undefined>(METHOD_METADATA, handler);
      if (method === undefined) continue;
      const targets = [handler, metatype];
      const declared =
        reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets) === true ||
        reflector.getAllAndOverride<boolean>(IS_AUTHENTICATED, targets) === true ||
        (reflector.getAllAndOverride<unknown[]>(REQUIRED_PERMISSIONS, targets)?.length ?? 0) > 0;
      const path = `${String(reflector.get(PATH_METADATA, metatype) ?? '')}/${String(reflector.get(PATH_METADATA, handler) ?? '')}`;
      routes.push({ route: `${RequestMethod[method]} ${path}`, declared });
    }
  }
  return routes;
}

/** Fails startup when any route lacks an authorization declaration (constitution §II). */
export function assertRoutesDeclareAuth(routes: RouteAuth[]): void {
  const missing = routes.filter((r) => !r.declared).map((r) => r.route);
  if (missing.length) {
    throw new Error(`Routes without an authorization declaration: ${missing.join(', ')}`);
  }
}
