CREATE TABLE "PortfolioCashBalance" (
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "cash" DECIMAL(65,30) NOT NULL,
    "settledCash" DECIMAL(65,30),
    "providerObservedAt" TIMESTAMP(3),
    "retrievedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PortfolioCashBalance_pkey" PRIMARY KEY ("provider", "providerAccountId", "currency")
);

CREATE INDEX "PortfolioCashBalance_provider_providerAccountId_idx"
ON "PortfolioCashBalance"("provider", "providerAccountId");

CREATE TABLE "CashBalancesFreshness" (
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "lastSuccessfulAt" TIMESTAMP(3),
    "providerObservedAt" TIMESTAMP(3),
    "lastFailedAt" TIMESTAMP(3),
    "errorCode" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CashBalancesFreshness_pkey" PRIMARY KEY ("provider", "providerAccountId")
);

ALTER TABLE "PortfolioCashBalance"
ADD CONSTRAINT "PortfolioCashBalance_cash_finite"
CHECK ("cash" <= 1e34::numeric AND "cash" >= -1e34::numeric);

ALTER TABLE "PortfolioCashBalance"
ADD CONSTRAINT "PortfolioCashBalance_settledCash_finite"
CHECK ("settledCash" IS NULL OR ("settledCash" <= 1e34::numeric AND "settledCash" >= -1e34::numeric));

ALTER TABLE "PortfolioCashBalance"
ADD CONSTRAINT "PortfolioCashBalance_currency_check"
CHECK ("currency" ~ '^[A-Z]{3}$');

ALTER TABLE "CashBalancesFreshness"
ADD CONSTRAINT "CashBalancesFreshness_status_check"
CHECK ("status" IN ('current', 'failed'));

ALTER TABLE "CashBalancesFreshness"
ADD CONSTRAINT "CashBalancesFreshness_state_check"
CHECK (
  ("status" = 'current' AND "lastSuccessfulAt" IS NOT NULL AND "lastFailedAt" IS NULL AND "errorCode" IS NULL)
  OR
  ("status" = 'failed' AND "lastFailedAt" IS NOT NULL AND "errorCode" IS NOT NULL)
);
