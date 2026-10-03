CREATE TABLE "IbkrFlexCredential" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ciphertext" BYTEA NOT NULL,
    "nonce" BYTEA NOT NULL,
    "authenticationTag" BYTEA NOT NULL,
    "keyVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IbkrFlexCredential_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IbkrFlexCredential_userId_key"
ON "IbkrFlexCredential"("userId");

ALTER TABLE "IbkrFlexCredential"
ADD CONSTRAINT "IbkrFlexCredential_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
