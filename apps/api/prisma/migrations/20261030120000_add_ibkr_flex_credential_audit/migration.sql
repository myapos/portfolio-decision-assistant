CREATE TABLE "IbkrFlexCredentialAuditEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IbkrFlexCredentialAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "IbkrFlexCredentialAuditEvent_userId_occurredAt_idx"
ON "IbkrFlexCredentialAuditEvent"("userId", "occurredAt");

ALTER TABLE "IbkrFlexCredentialAuditEvent"
ADD CONSTRAINT "IbkrFlexCredentialAuditEvent_action_check"
CHECK ("action" IN (
  'registered',
  'replaced',
  'disconnected',
  'authentication-failed'
));
