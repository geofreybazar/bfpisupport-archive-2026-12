import { randomBytes } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { recordAudit } from '../modules/audit/audit.writer.js';
import { AccountMailer } from '../modules/identity/account-mailer.js';
import { IdentityProvider } from '../modules/identity/identity-provider.js';
import { PasswordTokenService } from '../modules/identity/password-token.service.js';
import { UsersRepository } from '../modules/organization/users/users.repository.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CATEGORIES } from './categories.js';

export interface FirstAdminInput {
  email: string;
  firstName: string;
  lastName: string;
  rankOrPosition: string;
}

/**
 * Production setup (T146): the NHQ office, the FR-002 categories and the first Administrator, who
 * sets a password through the usual INITIAL_SET link. Refuses once an active Administrator exists;
 * after that, people are added through the admin screens.
 */
export async function createFirstAdmin(
  app: INestApplicationContext,
  input: FirstAdminInput,
): Promise<{ link: string }> {
  const prisma = app.get(PrismaService);
  const users = app.get(UsersRepository, { strict: false });
  const tokens = app.get(PasswordTokenService, { strict: false });
  const mailer = app.get(AccountMailer, { strict: false });
  const identity = app.get(IdentityProvider, { strict: false });

  const existing = await prisma.userRole.count({
    where: { role: 'ADMINISTRATOR', user: { status: 'ACTIVE' } },
  });
  if (existing > 0) throw new Error('An Administrator already exists. Add people in the app.');

  const passwordHash = await identity.hashPassword(randomBytes(32).toString('base64url'));
  return prisma.$transaction(async (tx) => {
    let nhq = await tx.office.findFirst({ where: { level: 'NHQ', parentId: null } });
    if (!nhq) {
      const created = await tx.office.create({
        data: { code: 'NHQ', name: 'BFP National Headquarters', level: 'NHQ', path: '' },
      });
      nhq = await tx.office.update({
        where: { id: created.id },
        data: { path: `/${created.id}/` },
      });
    }
    for (const [i, c] of CATEGORIES.entries()) {
      await tx.category.upsert({
        where: { name: c.name },
        create: {
          name: c.name,
          handlingType: c.handlingType,
          description: c.description,
          descriptionPrompt: c.prompt,
          isComplaint: !!c.isComplaint,
          sortOrder: i,
        },
        update: {},
      });
    }
    const user = await users.create(tx, {
      email: input.email,
      firstName: input.firstName,
      middleName: null,
      lastName: input.lastName,
      rankOrPosition: input.rankOrPosition,
      officeId: nhq.id,
      unitId: null,
      contactNumber: null,
      roles: ['REQUESTER', 'ADMINISTRATOR'],
      passwordHash,
    });
    const link = mailer.linkFor(
      `/reset-password/${await tokens.issue(tx, user.id, 'INITIAL_SET')}`,
    );
    await mailer.send({ toUserId: user.id, template: 'PASSWORD_SET_LINK', link }, tx);
    await recordAudit(tx, {
      actorId: null,
      requestId: 'cli:setup',
      action: 'USER_CREATED',
      targetType: 'User',
      targetId: user.id,
      officeId: nhq.id,
      after: { email: user.email, roles: 'REQUESTER,ADMINISTRATOR', via: 'setup command' },
    });
    return { link };
  });
}
