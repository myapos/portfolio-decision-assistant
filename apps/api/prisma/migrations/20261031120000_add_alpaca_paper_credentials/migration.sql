CREATE TABLE "AlpacaPaperCredential" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ciphertext" BYTEA NOT NULL,
    "nonce" BYTEA NOT NULL,
    "authenticationTag" BYTEA NOT NULL,
    "keyVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AlpacaPaperCredential_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AlpacaPaperCredentialAuditEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlpacaPaperCredentialAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AlpacaPaperCredential_userId_key"
ON "AlpacaPaperCredential"("userId");

CREATE INDEX "AlpacaPaperCredentialAuditEvent_userId_occurredAt_idx"
ON "AlpacaPaperCredentialAuditEvent"("userId", "occurredAt");

ALTER TABLE "AlpacaPaperCredential"
ADD CONSTRAINT "AlpacaPaperCredential_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
