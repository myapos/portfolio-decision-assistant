CREATE TABLE "PortfolioTransaction" (
  "provider" TEXT NOT NULL,
  "providerAccountId" TEXT NOT NULL,
  "providerTransactionId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "effectiveAt" TIMESTAMP(3) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "amount" DECIMAL(65,30) NOT NULL,
  "providerObservedAt" TIMESTAMP(3),
  "retrievedAt" TIMESTAMP(3) NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "correctedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PortfolioTransaction_pkey" PRIMARY KEY ("provider", "providerAccountId", "providerTransactionId")
);

CREATE TABLE "PortfolioSnapshot" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "capturedAt" TIMESTAMP(3) NOT NULL,
  "valuationAt" TIMESTAMP(3) NOT NULL,
  "value" DECIMAL(65,30) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "earliestInputAt" TIMESTAMP(3),
  "latestInputAt" TIMESTAMP(3),
  "exchangeRates" JSONB NOT NULL,
  "inputFingerprint" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PortfolioSnapshot_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TransactionsFreshness" (
  "provider" TEXT NOT NULL,
  "providerAccountId" TEXT NOT NULL,
  "lastSuccessfulAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TransactionsFreshness_pkey" PRIMARY KEY ("provider", "providerAccountId")
);

CREATE INDEX "PortfolioTransaction_provider_providerAccountId_effectiveAt_idx"
  ON "PortfolioTransaction"("provider", "providerAccountId", "effectiveAt");
CREATE UNIQUE INDEX "PortfolioSnapshot_userId_inputFingerprint_key"
  ON "PortfolioSnapshot"("userId", "inputFingerprint");
CREATE INDEX "PortfolioSnapshot_userId_valuationAt_idx"
  ON "PortfolioSnapshot"("userId", "valuationAt");
ALTER TABLE "PortfolioSnapshot" ADD CONSTRAINT "PortfolioSnapshot_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
