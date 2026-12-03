import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import type { DiscoveryService, Reflector } from '@nestjs/core';
import type { Permission } from '@isupport/shared';
import {
  IS_AUTHENTICATED,
  IS_PUBLIC,
  REQUIRED_PERMISSIONS,
} from '../decorators/auth.decorators.js';

export interface RouteAuth {
  route: string;
  declared: boolean;
  /** How the route is guarded; `permissions` lists the any-of set for 'permission'. */
  access: 'public' | 'authenticated' | 'permission' | 'none';
  permissions: Permission[];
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
      const permissions =
        reflector.getAllAndOverride<Permission[] | undefined>(REQUIRED_PERMISSIONS, targets) ?? [];
      // Same precedence as PolicyGuard: public, then authenticated, then permissions.
      const access: RouteAuth['access'] = reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)
        ? 'public'
        : reflector.getAllAndOverride<boolean>(IS_AUTHENTICATED, targets)
          ? 'authenticated'
          : permissions.length
            ? 'permission'
            : 'none';
      const declared = access !== 'none';
      const path = `${String(reflector.get(PATH_METADATA, metatype) ?? '')}/${String(reflector.get(PATH_METADATA, handler) ?? '')}`;
      routes.push({ route: `${RequestMethod[method]} ${path}`, declared, access, permissions });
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
