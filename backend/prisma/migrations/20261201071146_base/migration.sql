-- Case-insensitive unique emails (User.email).
CREATE EXTENSION IF NOT EXISTS citext;

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('AUTH_LOGIN_SUCCESS', 'AUTH_LOGIN_FAILED', 'AUTH_LOCKED', 'AUTH_UNLOCKED', 'AUTH_PASSWORD_CHANGED', 'AUTH_PASSWORD_RESET_REQUESTED', 'AUTH_PASSWORD_RESET', 'AUTH_SESSIONS_REVOKED', 'AUTH_MFA_ENROLLED', 'AUTH_MFA_RESET', 'AUTH_MFA_FAILED', 'USER_CREATED', 'USER_UPDATED', 'USER_ROLES_CHANGED', 'USER_DEACTIVATED', 'USER_REACTIVATED', 'USER_IMPORT_BATCH', 'OFFICE_CREATED', 'OFFICE_UPDATED', 'OFFICE_MOVED', 'OFFICE_DEACTIVATED', 'UNIT_CREATED', 'UNIT_UPDATED', 'UNIT_DEACTIVATED', 'TEAM_CREATED', 'TEAM_UPDATED', 'TEAM_MEMBERS_CHANGED', 'TEAM_DEACTIVATED', 'SYSTEM_CREATED', 'SYSTEM_UPDATED', 'SYSTEM_DEACTIVATED', 'CATEGORY_CREATED', 'CATEGORY_UPDATED', 'CATEGORY_DEACTIVATED', 'SETTING_CHANGED', 'TICKET_CREATED', 'TICKET_ASSIGNED', 'TICKET_REASSIGNED', 'TICKET_RECLASSIFIED', 'TICKET_PRIORITY_CHANGED', 'TICKET_ESCALATED', 'TICKET_REJECTED', 'TICKET_LINKED', 'TICKET_STARTED', 'TICKET_AWAITING_REQUESTER', 'TICKET_RESUMED', 'TICKET_RESOLVED', 'TICKET_CONFIRMED', 'TICKET_REOPENED', 'TICKET_AUTO_CLOSED', 'ATTACHMENT_DOWNLOADED', 'CONTENT_REDACTED');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('REQUESTER', 'TRIAGE_OFFICER', 'SUPPORT_AGENT', 'TEAM_LEAD', 'SYSTEM_OWNER', 'ADMINISTRATOR', 'MANAGEMENT', 'AUDITOR');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "OfficeLevel" AS ENUM ('NHQ', 'REGIONAL', 'DISTRICT_PROVINCIAL', 'CITY_MUNICIPAL_STATION');

-- CreateTable
CREATE TABLE "AuditEntry" (
    "id" BIGSERIAL NOT NULL,
    "occurredAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" UUID,
    "actorEmailHash" VARCHAR(64),
    "action" "AuditAction" NOT NULL,
    "targetType" VARCHAR(50) NOT NULL,
    "targetId" VARCHAR(100) NOT NULL,
    "officeId" INTEGER,
    "before" JSONB,
    "after" JSONB,
    "ipAddress" VARCHAR(45),
    "requestId" VARCHAR(64) NOT NULL,

    CONSTRAINT "AuditEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" CITEXT NOT NULL,
    "firstName" VARCHAR(100) NOT NULL,
    "middleName" VARCHAR(100),
    "lastName" VARCHAR(100) NOT NULL,
    "rankOrPosition" VARCHAR(100) NOT NULL,
    "officeId" INTEGER NOT NULL,
    "unitId" INTEGER,
    "contactNumber" VARCHAR(20),
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "deactivatedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Credential" (
    "userId" UUID NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT true,
    "failedAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMPTZ,
    "passwordChangedAt" TIMESTAMPTZ,
    "mfaSecretEnc" TEXT,
    "mfaEnabledAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Credential_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "UserRole" (
    "userId" UUID NOT NULL,
    "role" "Role" NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserRole_pkey" PRIMARY KEY ("userId","role")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "familyId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ NOT NULL,
    "familyExpiresAt" TIMESTAMPTZ NOT NULL,
    "rotatedAt" TIMESTAMPTZ,
    "revokedAt" TIMESTAMPTZ,
    "userAgent" VARCHAR(300),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Office" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "level" "OfficeLevel" NOT NULL,
    "parentId" INTEGER,
    "path" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deactivatedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Office_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Unit" (
    "id" SERIAL NOT NULL,
    "officeId" INTEGER NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deactivatedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" VARCHAR(100) NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" UUID,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "AuditEntry_occurredAt_idx" ON "AuditEntry"("occurredAt" DESC);

-- CreateIndex
CREATE INDEX "AuditEntry_actorId_occurredAt_idx" ON "AuditEntry"("actorId", "occurredAt");

-- CreateIndex
CREATE INDEX "AuditEntry_action_occurredAt_idx" ON "AuditEntry"("action", "occurredAt");

-- CreateIndex
CREATE INDEX "AuditEntry_targetType_targetId_idx" ON "AuditEntry"("targetType", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_officeId_idx" ON "User"("officeId");

-- CreateIndex
CREATE INDEX "UserRole_role_idx" ON "UserRole"("role");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "RefreshToken_familyId_idx" ON "RefreshToken"("familyId");

-- CreateIndex
CREATE UNIQUE INDEX "Office_code_key" ON "Office"("code");

-- CreateIndex
CREATE INDEX "Office_parentId_idx" ON "Office"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "Unit_officeId_name_key" ON "Unit"("officeId", "name");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Credential" ADD CONSTRAINT "Credential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Office" ADD CONSTRAINT "Office_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Office"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Unit" ADD CONSTRAINT "Unit_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Office scope uses prefix matching on the materialised path (R-09, ADR-003).
CREATE INDEX "Office_path_prefix_idx" ON "Office" ("path" text_pattern_ops);

-- Audit entries are append-only (FR-060, R-17): no role may change or delete them.
REVOKE UPDATE, DELETE, TRUNCATE ON "AuditEntry" FROM PUBLIC;
REVOKE UPDATE, DELETE ON "AuditEntry" FROM CURRENT_USER;

CREATE FUNCTION forbid_append_only_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "AuditEntry_append_only"
  BEFORE UPDATE OR DELETE ON "AuditEntry"
  FOR EACH ROW EXECUTE FUNCTION forbid_append_only_change();
